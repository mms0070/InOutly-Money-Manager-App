import { motion } from 'motion/react';
import { CalendarCheck, Check, CheckCircle, CloudArrowDown, CloudArrowUp, GoogleLogo, Info, ShieldCheck, Warning } from '@phosphor-icons/react';
import { useEffect, useState, type ReactNode } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { ListRow, Switch } from '../components/ui/Controls';
import { Sheet } from '../components/ui/Sheet';
import { useConfirm } from '../components/ui/Overlays';
import { DriveChip, DriveGlyph } from '../components/backup/DriveStatus';
import { useUI } from '../state/ui';
import { useSettings, useSetting } from '../state/settings';
import { toast } from '../state/toast';
import type { BackupSchedule } from '../db/types';
import { downloadBackup, listBackups, type DriveFile } from '../backup/drive';
import { ensureDrive, refreshDriveAccount, signOutDrive, timeAgo, useDriveStatus } from '../backup/driveSession';
import { runDriveBackup } from '../backup/scheduler';
import { confirmAndRestore } from '../backup/restoreFlow';
import { DriveBackup } from '../native/driveBackup';
import { isNative } from '../native/platform';
import { feedback } from '../lib/feedback';
import { format, friendlyDateTime, startOfDay } from '../lib/dates';
import { press } from '../lib/motion';

const FREQUENCIES: { value: Exclude<BackupSchedule, 'off'>; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

function time12(t: string): string {
  const [h, m] = t.split(':').map(Number);
  return format(new Date(2000, 0, 1, h || 0, m || 0), 'h:mm a');
}

/** "Today, 9:00 PM", "Tomorrow, 9:00 PM" or "Fri 12 Dec, 9:00 PM". */
function whenShort(at: number, now: number): string {
  const days = Math.round((startOfDay(at).getTime() - startOfDay(now).getTime()) / 86_400_000);
  const day = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : format(at, 'EEE d MMM');
  return `${day}, ${format(at, 'h:mm a')}`;
}

function kb(size?: number): string | null {
  if (!size) return null;
  return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function DriveScreen() {
  const popScreen = useUI((s) => s.popScreen);
  const set = useSettings((s) => s.set);
  const keep = useSetting('backupKeep');
  const wifiOnly = useSetting('backupWifiOnly');
  const st = useDriveStatus();
  const [busy, setBusy] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFile[] | null>(null);
  const [confirm, dialog] = useConfirm();
  const auto = st.schedule !== 'off';

  useEffect(() => {
    void refreshDriveAccount();
  }, []);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      feedback('error');
      toast({ message: (e as Error).message || 'Something went wrong', tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const connect = () =>
    run('connect', async () => {
      await ensureDrive();
      feedback('success');
      const who = useSettings.getState().s.driveAccount;
      toast({ message: who ? `Connected to ${who}` : 'Google Drive connected', tone: 'success' });
    });

  const backupNow = () =>
    run('backup', async () => {
      await ensureDrive();
      await runDriveBackup('manual');
      feedback('success');
      toast({ message: 'Backed up to Google Drive', tone: 'success' });
    });

  const openRestore = () =>
    run('list', async () => {
      await ensureDrive();
      setDriveFiles(await listBackups());
    });

  const signOut = async () => {
    const ok = await confirm({
      title: 'Sign out of Google Drive?',
      body: 'Automatic backups stop on this phone. Backups already in your Drive are kept — sign in again any time to restore them.',
      confirmLabel: 'Sign out',
      danger: true,
    });
    if (!ok) return;
    await run('signout', async () => {
      await signOutDrive();
      feedback('delete');
      toast({ message: 'Signed out of Google Drive' });
    });
  };

  const setSchedule = (v: BackupSchedule) => {
    set('backupSchedule', v);
    // Android 13+: allow a notification if a background backup ever fails.
    if (isNative && v !== 'off') void DriveBackup.requestNotificationPermission().catch(() => undefined);
  };

  const description = !st.configured
    ? 'Google sign-in isn’t set up for this build yet. Use a backup file from Backup & Restore meanwhile — it holds exactly the same data.'
    : st.connected
      ? 'Your data is copied to a private InOutly folder in your own Google Drive. Only this app can read it.'
      : 'Connect a Google account to keep a copy of everything in your own Google Drive — automatically, even when InOutly is closed.';

  return (
    <div className="flex min-h-full flex-col">
      <ScreenHeader
        title="Google Drive"
        onBack={popScreen}
        actions={
          st.connected ? (
            <motion.button
              type="button"
              whileTap={press}
              disabled={!!busy}
              onClick={() => void signOut()}
              className="mr-2 h-9 rounded-full px-4 text-[13px] font-semibold text-out hairline hover:bg-out-soft disabled:opacity-45"
            >
              Sign out
            </motion.button>
          ) : undefined
        }
      />

      <div className="flex-1 px-5 pb-6">
        {/* Status */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-[28px] p-5"
          style={{ background: 'linear-gradient(150deg, var(--hero-from), var(--hero-to))', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--gold) 26%, transparent), var(--shadow)' }}
        >
          <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--gold)_20%,transparent),transparent_70%)]" aria-hidden />
          <div className="flex items-start gap-4">
            <DriveGlyph st={st} size={56} ring="var(--hero-from)" />
            <div className="min-w-0 flex-1 pt-0.5">
              <DriveChip st={st} />
              <h2 className="mt-2 font-serif text-[21px] font-semibold leading-tight text-text">Google Drive automatic backup</h2>
            </div>
          </div>
          <p className="relative mt-3 text-[13.5px] leading-relaxed text-text-2">{description}</p>
          {st.connected && (
            <div className="relative mt-4 flex items-center gap-3 rounded-2xl bg-[color-mix(in_srgb,var(--surface)_70%,transparent)] px-3 py-2.5 hairline">
              <span className="grid size-9 shrink-0 place-items-center rounded-full gold-fill font-serif text-[16px] font-bold" aria-hidden>
                {(st.account ?? 'G').charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-text-3">Backing up to</span>
                <span className="block truncate text-[14.5px] font-semibold text-text">{st.account ?? 'Your Google account'}</span>
              </span>
              <ShieldCheck size={20} weight="duotone" className="shrink-0 text-in" aria-label="Private app folder" />
            </div>
          )}
        </motion.section>

        {/* Last backup */}
        <section className="mt-4 rounded-[var(--radius-card)] bg-surface p-4 hairline">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-text-3">Last backup</p>
            {st.last && <span className="text-[12.5px] font-semibold text-in">{timeAgo(st.last.at, st.now)}</span>}
          </div>
          <p className="mt-1.5 font-serif text-[20px] font-semibold text-text">{st.last ? format(st.last.at, 'EEE, d MMM yyyy · h:mm a') : 'No backup yet'}</p>
          <p className="mt-0.5 text-[12.5px] text-text-3">
            {st.last
              ? [st.last.trigger === 'manual' ? 'Backed up by you' : 'Automatic backup', kb(st.last.size)].filter(Boolean).join(' · ')
              : st.connected
                ? 'Tap “Back up now” below to make the first one.'
                : 'Connect your Google account to start.'}
          </p>
          {st.failure && (
            <p className="mt-3 flex gap-2 rounded-xl bg-out-soft px-3 py-2.5 text-[12.5px] leading-relaxed text-text-2">
              <Warning size={18} weight="fill" className="mt-0.5 shrink-0 text-out" aria-hidden />
              <span>
                <b className="text-text">Last attempt failed</b> · {friendlyDateTime(st.failure.at)}
                {st.failure.message ? <span className="block">{st.failure.message}</span> : null}
              </span>
            </p>
          )}
          {st.nextAt && (
            <p className="mt-3 flex items-center gap-2 border-t border-[var(--border)] pt-3 text-[13px] text-text-2">
              <CalendarCheck size={18} weight="duotone" className="shrink-0 text-gold" aria-hidden />
              <span className="whitespace-nowrap">Next automatic backup</span>
              <span className="ml-auto whitespace-nowrap font-semibold text-text">{whenShort(st.nextAt, st.now)}</span>
            </p>
          )}
        </section>

        {/* Automatic backup */}
        <section className="mt-4 overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
          <div className="flex items-center gap-3 px-4 py-3.5">
            <span className="min-w-0 flex-1">
              <span className="block text-[15.5px] font-semibold text-text">Automatic backup</span>
              <span className="block text-[12.5px] text-text-3">
                {auto ? `${FREQUENCIES.find((f) => f.value === st.schedule)?.label} at ${time12(st.time)}` : 'Off — only when you tap Back up now'}
              </span>
            </span>
            <Switch checked={auto} onChange={(v) => setSchedule(v ? 'daily' : 'off')} label="Automatic backup" />
          </div>
          {auto && (
            <div className="border-t border-[var(--border)] px-4 pb-4 pt-3.5">
              <div role="radiogroup" aria-label="How often" className="grid grid-cols-3 gap-2">
                {FREQUENCIES.map((f) => (
                  <Radio key={f.value} selected={st.schedule === f.value} onSelect={() => setSchedule(f.value)}>
                    {f.label}
                  </Radio>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="rounded-2xl bg-surface-2 px-3 pb-1.5 pt-2 hairline">
                  <span className="block text-[11.5px] font-medium text-text-3">At</span>
                  <input type="time" value={st.time} onChange={(e) => set('backupTime', e.target.value)} className="h-8 w-full bg-transparent text-[16px] font-semibold text-text outline-none" />
                </label>
                <label className="rounded-2xl bg-surface-2 px-3 pb-1.5 pt-2 hairline">
                  <span className="block text-[11.5px] font-medium text-text-3">Keep on Drive</span>
                  <select value={keep} onChange={(e) => set('backupKeep', Number(e.target.value))} className="h-8 w-full bg-transparent text-[16px] font-semibold text-text outline-none">
                    {[5, 10, 20, 30].map((n) => (
                      <option key={n} value={n}>
                        Last {n}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {isNative && (
                <Checkbox checked={wifiOnly} onChange={(v) => set('backupWifiOnly', v)} title="Only on Wi-Fi" subtitle="Waits for Wi-Fi to save mobile data" />
              )}
              <p className="mt-3 flex gap-2 text-[12px] leading-relaxed text-text-3">
                <Info size={16} className="mt-px shrink-0" aria-hidden />
                {isNative
                  ? st.connected
                    ? 'Runs on its own, even when InOutly is closed. If one fails, you get a notification.'
                    : 'Starts once you connect your Google account.'
                  : 'Runs when InOutly is open at or after this time.'}
              </p>
            </div>
          )}
        </section>

        {/* History */}
        {st.history.length > 0 && (
          <>
            <p className="mb-2.5 mt-7 px-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-3">Recent Drive backups</p>
            <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
              {st.history.slice(0, 5).map((h) => (
                <div key={h.id} className="flex items-start gap-3 px-4 py-3">
                  {h.ok ? <CheckCircle size={20} weight="fill" className="mt-0.5 text-in" aria-label="Succeeded" /> : <Warning size={20} weight="fill" className="mt-0.5 text-warn" aria-label="Failed" />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] text-text">{friendlyDateTime(h.at)}</span>
                    <span className="block truncate text-[12.5px] text-text-3">
                      {h.ok ? [h.trigger === 'manual' ? 'By you' : 'Automatic', kb(h.size)].filter(Boolean).join(' · ') : h.message}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Actions */}
      <div className="sticky bottom-0 z-20 border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_92%,transparent)] px-5 pb-[max(env(safe-area-inset-bottom),14px)] pt-3 backdrop-blur-xl">
        {st.connected || !st.configured ? (
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="solid" size="lg" disabled={!st.configured || !!busy} onClick={() => void openRestore()} icon={<CloudArrowDown size={20} weight="bold" />}>
              {busy === 'list' ? 'Loading…' : 'Restore'}
            </Button>
            <Button variant="gold" size="lg" disabled={!st.configured || !!busy} onClick={() => void backupNow()} icon={<CloudArrowUp size={20} weight="bold" />}>
              {busy === 'backup' ? 'Backing up…' : 'Back up now'}
            </Button>
          </div>
        ) : (
          <>
            <Button variant="gold" size="lg" block disabled={!!busy} onClick={() => void connect()} icon={<GoogleLogo size={20} weight="bold" />}>
              {busy === 'connect' ? 'Connecting…' : 'Connect Google account'}
            </Button>
            <p className="mt-2 text-center text-[11.5px] leading-snug text-text-3">InOutly only gets its own private folder in your Drive.</p>
          </>
        )}
      </div>

      <Sheet open={driveFiles !== null} onClose={() => setDriveFiles(null)} title="Restore from Drive">
        {driveFiles?.length === 0 ? (
          <p className="py-8 text-center text-[14px] text-text-3">No backups found on Google Drive yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-surface hairline">
            {driveFiles?.map((f) => {
              const at = new Date(f.createdTime).getTime();
              return (
                <ListRow
                  key={f.id}
                  icon={<CloudArrowDown size={20} weight="duotone" />}
                  title={friendlyDateTime(at)}
                  subtitle={kb(Number(f.size)) ?? f.name}
                  onClick={() =>
                    void run('restore', async () => {
                      const text = await downloadBackup(f.id);
                      setDriveFiles(null);
                      await confirmAndRestore(confirm, text, friendlyDateTime(at));
                    })
                  }
                />
              );
            })}
          </div>
        )}
      </Sheet>
      {dialog}
    </div>
  );
}

function Radio({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={selected}
      whileTap={press}
      onClick={() => {
        feedback('toggle');
        onSelect();
      }}
      className={`flex h-12 items-center gap-2 rounded-2xl px-3 text-[14px] font-semibold transition-colors ${selected ? 'bg-gold-soft text-text shadow-[inset_0_0_0_1.5px_var(--gold)]' : 'bg-surface-2 text-text-2 hairline'}`}
    >
      <span className={`grid size-[18px] shrink-0 place-items-center rounded-full border-2 ${selected ? 'border-gold' : 'border-[var(--border-strong)]'}`} aria-hidden>
        {selected && <span className="size-2 rounded-full bg-gold" />}
      </span>
      {children}
    </motion.button>
  );
}

function Checkbox({ checked, onChange, title, subtitle }: { checked: boolean; onChange: (v: boolean) => void; title: string; subtitle: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => {
        feedback('toggle');
        onChange(!checked);
      }}
      className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-surface-2 px-3 py-2.5 text-left hairline"
    >
      <span className={`grid size-[22px] shrink-0 place-items-center rounded-md transition-colors ${checked ? 'bg-gold text-on-gold' : 'shadow-[inset_0_0_0_2px_var(--border-strong)]'}`} aria-hidden>
        {checked && <Check size={14} weight="bold" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium text-text">{title}</span>
        <span className="block text-[12px] text-text-3">{subtitle}</span>
      </span>
    </button>
  );
}
