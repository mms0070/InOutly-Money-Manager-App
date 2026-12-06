import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { formatDistanceToNowStrict } from 'date-fns';
import { db } from '../db/db';
import type { BackupLog, BackupSchedule } from '../db/types';
import { useSettings, useSetting } from '../state/settings';
import { isNative } from '../native/platform';
import { connectDrive, disconnectDrive, fetchAccountEmail, hasValidToken, isDriveConfigured } from './drive';

/** Makes sure there is a Drive token (signing in if needed) and remembers which account it is. */
export async function ensureDrive(): Promise<void> {
  const { s, set } = useSettings.getState();
  if (!hasValidToken()) {
    const email = await connectDrive(isNative || !s.driveConnected);
    if (email) set('driveAccount', email);
  }
  if (!s.driveConnected) set('driveConnected', true);
  if (!useSettings.getState().s.driveAccount) {
    const email = await fetchAccountEmail().catch(() => null);
    if (email) set('driveAccount', email);
  }
}

/** Stops automatic backups and revokes Drive access. Backups already on Drive are kept. */
export async function signOutDrive(): Promise<void> {
  const { s, set } = useSettings.getState();
  await disconnectDrive(s.driveAccount);
  set('driveConnected', false);
  set('driveAccount', null);
}

/** Fills in the account email for connections made before the app stored it (never shows UI). */
export async function refreshDriveAccount(): Promise<void> {
  const { s, set } = useSettings.getState();
  if (!s.driveConnected || s.driveAccount) return;
  try {
    if (isNative && !hasValidToken()) {
      const email = await connectDrive(false);
      if (email) {
        set('driveAccount', email);
        return;
      }
    }
    if (hasValidToken()) {
      const email = await fetchAccountEmail();
      if (email) set('driveAccount', email);
    }
  } catch {
    // Shown as "Your Google account" until the next backup.
  }
}

const HOUR = 3_600_000;

/** Same rule as BackupScheduler.isDue on Android. */
function isDue(schedule: BackupSchedule, lastAt: number | null, at: number): boolean {
  if (!lastAt) return true;
  const hours = (at - lastAt) / HOUR;
  if (schedule === 'daily') return hours >= 20;
  if (schedule === 'weekly') return hours >= 6 * 24 + 20;
  if (schedule === 'monthly') {
    const a = new Date(lastAt);
    const b = new Date(at);
    return a.getFullYear() !== b.getFullYear() || a.getMonth() !== b.getMonth();
  }
  return false;
}

/** When the next automatic backup should run (the job checks once a day at the chosen time). */
export function nextBackupAt(schedule: BackupSchedule, time: string, lastAt: number | null, now = Date.now()): number | null {
  if (schedule === 'off') return null;
  const [h, m] = time.split(':').map(Number);
  const d = new Date(now);
  let day = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h || 0, m || 0);
  if (day.getTime() <= now) day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, h || 0, m || 0);
  for (let i = 0; i < 40; i++) {
    if (isDue(schedule, lastAt, day.getTime())) return day.getTime();
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, h || 0, m || 0);
  }
  return null;
}

/** Re-renders every minute (and when the app comes back), so "5 min ago" never goes stale. */
export function useNow(every = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const t = window.setInterval(tick, every);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [every]);
  return now;
}

export function timeAgo(at: number, now = Date.now()): string {
  if (now - at < 60_000) return 'just now';
  return formatDistanceToNowStrict(at, { addSuffix: true });
}

export type DriveTone = 'ok' | 'warn' | 'fail' | 'off';

export interface DriveStatus {
  ready: boolean;
  configured: boolean;
  connected: boolean;
  account: string | null;
  schedule: BackupSchedule;
  time: string;
  /** Newest successful Drive backup. */
  last: BackupLog | null;
  /** Newest attempt, if it failed after the last success. */
  failure: BackupLog | null;
  history: BackupLog[];
  nextAt: number | null;
  now: number;
  tone: DriveTone;
  /** One short line for status rows, e.g. "Backed up 5 minutes ago". */
  headline: string;
  /** Second line: account and schedule, or what to do. */
  detail: string;
}

const SCHEDULE_LABEL: Record<BackupSchedule, string> = { off: 'Auto backup off', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };

/** Google Drive backup status for the whole app (Home, More, Backup, Drive screens). */
export function useDriveStatus(): DriveStatus {
  const now = useNow();
  const connected = useSetting('driveConnected');
  const account = useSetting('driveAccount');
  const schedule = useSetting('backupSchedule');
  const time = useSetting('backupTime');
  const rows = useLiveQuery(() => db.backups.orderBy('at').reverse().filter((b) => b.target === 'drive').limit(20).toArray(), []);

  return useMemo(() => {
    const configured = isDriveConfigured();
    const history = rows ?? [];
    const last = history.find((b) => b.ok) ?? null;
    const failure = history[0] && !history[0].ok ? history[0] : null;
    const nextAt = connected ? nextBackupAt(schedule, time, last?.at ?? null, now) : null;
    const plan = SCHEDULE_LABEL[schedule];

    let tone: DriveTone;
    let headline: string;
    let detail: string;
    if (!configured) {
      tone = 'off';
      headline = 'Google Drive isn’t set up';
      detail = 'Use a backup file for now';
    } else if (!connected) {
      tone = 'warn';
      headline = 'Google Drive not connected';
      detail = 'Tap to connect and back up automatically';
    } else if (failure) {
      tone = 'fail';
      headline = 'Last Drive backup failed';
      detail = last ? `Last good one ${timeAgo(last.at, now)}` : 'Tap to try again';
    } else if (last) {
      tone = 'ok';
      headline = `Backed up ${timeAgo(last.at, now)}`;
      detail = `${account ?? 'Google Drive'} · ${plan}`;
    } else {
      tone = 'warn';
      headline = 'Connected · no backup yet';
      detail = `${account ?? 'Google Drive'} · tap to back up now`;
    }
    return { ready: rows !== undefined, configured, connected, account, schedule, time, last, failure, history, nextAt, now, tone, headline, detail };
  }, [rows, connected, account, schedule, time, now]);
}

export const TONE_COLOR: Record<DriveTone, string> = {
  ok: 'var(--in)',
  warn: 'var(--warn)',
  fail: 'var(--out)',
  off: 'var(--text-3)',
};
