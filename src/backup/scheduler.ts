import { useEffect } from 'react';
import { db, uid } from '../db/db';
import type { BackupSchedule } from '../db/types';
import { useSettings } from '../state/settings';
import { useData } from '../state/data';
import { isNative } from '../native/platform';
import { DriveBackup } from '../native/driveBackup';
import { backupFileName, createBackup } from './backupFile';
import { hasValidToken, isDriveConfigured, pruneBackups, uploadBackup } from './drive';

/** The most recent moment a scheduled backup should have happened. */
export function lastSlot(schedule: BackupSchedule, time: string, now = Date.now()): number | null {
  if (schedule === 'off') return null;
  const [h, m] = time.split(':').map(Number);
  const d = new Date(now);
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h || 0, m || 0).getTime();
  const daily = today <= now ? today : today - 86_400_000;
  if (schedule === 'daily') return daily;
  if (schedule === 'weekly') return daily - 6 * 86_400_000;
  const first = new Date(d.getFullYear(), d.getMonth(), 1, h || 0, m || 0).getTime();
  return first <= now ? first : new Date(d.getFullYear(), d.getMonth() - 1, 1, h || 0, m || 0).getTime();
}

export function isBackupDue(schedule: BackupSchedule, time: string, lastBackupAt: number | null, now = Date.now()): boolean {
  const slot = lastSlot(schedule, time, now);
  if (slot === null) return false;
  return !lastBackupAt || lastBackupAt < slot;
}

/** Runs one Drive backup from the app (needs a valid token) and records it in the history. */
export async function runDriveBackup(trigger: 'manual' | 'scheduled'): Promise<void> {
  const { s, set } = useSettings.getState();
  try {
    const backup = await createBackup();
    const json = JSON.stringify(backup);
    await uploadBackup(backupFileName(backup.exportedAt), json);
    await pruneBackups(s.backupKeep);
    set('lastBackupAt', backup.exportedAt);
    if (isNative) await DriveBackup.markBackedUp({ at: backup.exportedAt }).catch(() => undefined);
    await db.backups.add({ id: uid(), at: Date.now(), target: 'drive', trigger, ok: true, size: json.length });
  } catch (e) {
    await db.backups.add({ id: uid(), at: Date.now(), target: 'drive', trigger, ok: false, message: (e as Error).message });
    throw e;
  }
}

/* ----------------------------- Android ------------------------------ */

const SNAPSHOT_PATH = 'backup/latest.json';

/** Writes the snapshot the native background job uploads (files/backup/latest.json). */
async function writeSnapshot(): Promise<void> {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
  const json = JSON.stringify(await createBackup());
  await Filesystem.writeFile({ path: SNAPSHOT_PATH, data: json, directory: Directory.Data, encoding: Encoding.UTF8, recursive: true });
}

/** Pulls results of background backups into settings + history. */
export async function syncNativeStatus(): Promise<void> {
  if (!isNative) return;
  const { s, set } = useSettings.getState();
  const st = await DriveBackup.getStatus().catch(() => null);
  if (!st) return;
  if (st.account && s.driveConnected && !s.driveAccount) set('driveAccount', st.account);
  if (st.lastSuccessAt && st.lastSuccessAt > (s.lastBackupAt ?? 0) + 1000) {
    set('lastBackupAt', st.lastSuccessAt);
    await db.backups.add({ id: uid(), at: st.lastSuccessAt, target: 'drive', trigger: 'scheduled', ok: true });
  }
  if (st.lastErrorAt && st.lastErrorAt > s.nativeErrorSeenAt) {
    set('nativeErrorSeenAt', st.lastErrorAt);
    await db.backups.add({ id: uid(), at: st.lastErrorAt, target: 'drive', trigger: 'scheduled', ok: false, message: st.lastError ?? 'Backup failed' });
  }
}

function useNativeBackup(): void {
  const { entries, accounts, categories, trash } = useData();
  const schedule = useSettings((st) => st.s.backupSchedule);
  const time = useSettings((st) => st.s.backupTime);
  const keep = useSettings((st) => st.s.backupKeep);
  const wifiOnly = useSettings((st) => st.s.backupWifiOnly);
  const connected = useSettings((st) => st.s.driveConnected);

  // Keep the snapshot fresh (debounced) whenever data changes.
  useEffect(() => {
    if (!isNative) return;
    const t = window.setTimeout(() => void writeSnapshot().catch((e) => console.warn('Snapshot failed', e)), 2500);
    return () => window.clearTimeout(t);
  }, [entries, accounts, categories, trash]);

  // Tell WorkManager about the schedule (the native side ignores unchanged settings).
  useEffect(() => {
    if (!isNative) return;
    void DriveBackup.schedule({ frequency: connected ? schedule : 'off', time, keep, wifiOnly }).catch(() => undefined);
  }, [schedule, time, keep, wifiOnly, connected]);

  // Snapshot on pause, read background results on resume.
  useEffect(() => {
    if (!isNative) return;
    let remove: (() => void) | undefined;
    void syncNativeStatus();
    void (async () => {
      const { App } = await import('@capacitor/app');
      const a = await App.addListener('pause', () => void writeSnapshot().catch(() => undefined));
      const b = await App.addListener('resume', () => void syncNativeStatus());
      remove = () => {
        void a.remove();
        void b.remove();
      };
    })();
    return () => remove?.();
  }, []);
}

/* ------------------------------- Web -------------------------------- */

let attemptedSlot: number | null = null;

/**
 * Web build: checks on start, when the app returns to the foreground and when the
 * connection comes back, and runs a due backup if Drive is connected.
 */
function useWebBackup(): void {
  useEffect(() => {
    if (isNative) return;
    const check = async () => {
      const { s } = useSettings.getState();
      if (!isDriveConfigured() || !s.driveConnected || !navigator.onLine) return;
      if (!isBackupDue(s.backupSchedule, s.backupTime, s.lastBackupAt)) return;
      const slot = lastSlot(s.backupSchedule, s.backupTime);
      if (slot === attemptedSlot) return;
      attemptedSlot = slot;
      if (!hasValidToken()) {
        await db.backups.add({ id: uid(), at: Date.now(), target: 'drive', trigger: 'scheduled', ok: false, message: 'Backup is due — open Backup and tap “Back up now” to reconnect Google.' });
        return;
      }
      await runDriveBackup('scheduled').catch(() => undefined);
    };
    void check();
    const onVis = () => document.visibilityState === 'visible' && void check();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', check);
    const t = window.setInterval(check, 5 * 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', check);
      window.clearInterval(t);
    };
  }, []);
}

export function useBackupScheduler(): void {
  useNativeBackup();
  useWebBackup();
}
