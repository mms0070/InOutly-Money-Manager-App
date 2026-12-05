import { CheckCircle, ClockCounterClockwise, CloudArrowDown, CloudArrowUp, DownloadSimple, FileArrowUp, FileXls, GoogleDriveLogo, Info, UploadSimple, Warning } from '@phosphor-icons/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { formatDistanceToNowStrict } from 'date-fns';
import { useRef, useState } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { ListRow, SectionTitle, Switch } from '../components/ui/Controls';
import { DriveBackup } from '../native/driveBackup';
import { Segmented } from '../components/ui/Segmented';
import { Sheet } from '../components/ui/Sheet';
import { useConfirm } from '../components/ui/Overlays';
import { useUI } from '../state/ui';
import { useData } from '../state/data';
import { useSettings, useSetting } from '../state/settings';
import { toast } from '../state/toast';
import { db, uid } from '../db/db';
import { completeReset, deleteAllEntries } from '../db/repo';
import type { BackupSchedule } from '../db/types';
import { backupFileName, createBackup, parseBackup, restoreBackup } from '../backup/backupFile';
import { connectDrive, disconnectDrive, downloadBackup, hasValidToken, isDriveConfigured, listBackups, type DriveFile } from '../backup/drive';
import { runDriveBackup } from '../backup/scheduler';
import { exportExcel } from '../backup/exporters';
import { isNative, saveFile, savedMessage } from '../native/platform';
import { downloadTemplate, importInOutlyExcel } from '../backup/excelImport';
import { feedback } from '../lib/feedback';
import { friendlyDateTime } from '../lib/dates';

export function BackupScreen() {
  const data = useData();
  const popScreen = useUI((s) => s.popScreen);
  const push = useUI((s) => s.push);
  const set = useSettings((s) => s.set);
  const schedule = useSetting('backupSchedule');
  const time = useSetting('backupTime');
  const keep = useSetting('backupKeep');
  const wifiOnly = useSetting('backupWifiOnly');
  const connected = useSetting('driveConnected');
  const lastBackupAt = useSetting('lastBackupAt');
  const currency = useSetting('currency');
  const history = useLiveQuery(() => db.backups.orderBy('at').reverse().limit(10).toArray(), []) ?? [];
  const [busy, setBusy] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFile[] | null>(null);
  const [confirm, dialog] = useConfirm();
  const fileInput = useRef<HTMLInputElement>(null);
  const excelInput = useRef<HTMLInputElement>(null);
  const configured = isDriveConfigured();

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

  const ensureToken = async () => {
    if (!hasValidToken()) await connectDrive(!connected);
    if (!connected) set('driveConnected', true);
  };

  const backupNow = () =>
    run('drive', async () => {
      await ensureToken();
      await runDriveBackup('manual');
      feedback('success');
      toast({ message: 'Backed up to Google Drive', tone: 'success' });
    });

  const openDriveRestore = () =>
    run('list', async () => {
      await ensureToken();
      setDriveFiles(await listBackups());
    });

  const restoreFrom = async (text: string, label: string) => {
    const b = parseBackup(text);
    const ok = await confirm({
      title: 'Restore this backup?',
      body: (
        <>
          <b>{label}</b> — {b.entries.filter((e) => !e.deletedAt).length} entries, {b.accounts.length} accounts.
          <br />
          This replaces everything currently in InOutly on this phone.
        </>
      ),
      confirmLabel: 'Restore',
      danger: true,
    });
    if (!ok) return;
    await restoreBackup(b);
    await useSettings.getState().load();
    feedback('success');
    toast({ message: 'Backup restored', tone: 'success' });
  };

  const saveBackupFile = () =>
    run('file', async () => {
      const b = await createBackup();
      const how = await saveFile(new Blob([JSON.stringify(b)], { type: 'application/json' }), backupFileName(b.exportedAt), 'InOutly backup');
      set('lastBackupAt', b.exportedAt);
      await db.backups.add({ id: uid(), at: Date.now(), target: 'device', trigger: 'manual', ok: true });
      feedback('success');
      toast({ message: savedMessage('Backup file', how), tone: 'success' });
    });

  return (
    <div className="pb-16">
      <ScreenHeader title="Backup & Restore" onBack={popScreen} />
      <div className="px-5">
        {/* Google Drive */}
        <div className="overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
          <div className="flex items-center gap-3 px-4 pb-2 pt-4">
            <span className="grid size-11 place-items-center rounded-2xl bg-gold-soft text-gold">
              <GoogleDriveLogo size={24} weight="duotone" aria-hidden />
            </span>
            <div className="flex-1">
              <p className="text-[16px] font-semibold text-text">Google Drive</p>
              <p className="text-[12.5px] text-text-3">
                {!configured ? 'Setup needed' : connected ? 'Connected · private app folder' : 'Not connected'}
                {lastBackupAt ? ` · last backup ${formatDistanceToNowStrict(lastBackupAt, { addSuffix: true })}` : ''}
              </p>
            </div>
          </div>

          {!configured && (
            <p className="mx-4 mb-3 flex gap-2 rounded-xl bg-warn-soft px-3 py-2.5 text-[12.5px] leading-relaxed text-text-2">
              <Info size={18} className="mt-0.5 shrink-0 text-warn" aria-hidden />
              Drive backup needs a Google Cloud sign-in key for this app (set as VITE_GOOGLE_CLIENT_ID). Until then, use the backup file below — it holds exactly the same data.
            </p>
          )}

          <div className="space-y-3 px-4 pb-4">
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-text-2">Automatic backup</p>
              <Segmented<BackupSchedule>
                label="Automatic backup"
                size="sm"
                value={schedule}
                onChange={(v) => {
                  set('backupSchedule', v);
                  // Android 13+: allow a notification if a background backup ever fails.
                  if (isNative && v !== 'off') void DriveBackup.requestNotificationPermission().catch(() => undefined);
                }}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'daily', label: 'Daily' },
                  { value: 'weekly', label: 'Weekly' },
                  { value: 'monthly', label: 'Monthly' },
                ]}
              />
            </div>
            {schedule !== 'off' && (
              <div className="flex gap-2">
                <label className="flex-1">
                  <span className="mb-1 block text-[12px] text-text-3">Time</span>
                  <input type="time" value={time} onChange={(e) => set('backupTime', e.target.value)} className="h-11 w-full rounded-xl bg-surface-2 px-3 text-[15px] outline-none hairline" />
                </label>
                <label className="flex-1">
                  <span className="mb-1 block text-[12px] text-text-3">Keep last</span>
                  <select value={keep} onChange={(e) => set('backupKeep', Number(e.target.value))} className="h-11 w-full rounded-xl bg-surface-2 px-3 text-[15px] outline-none hairline">
                    {[5, 10, 20, 30].map((n) => (
                      <option key={n} value={n}>
                        {n} backups
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {schedule !== 'off' && isNative && (
              <div className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
                <span className="flex-1 text-[14px] text-text">Only on Wi-Fi</span>
                <Switch checked={wifiOnly} onChange={(v) => set('backupWifiOnly', v)} label="Back up only on Wi-Fi" />
              </div>
            )}
            {schedule !== 'off' && (
              <p className="text-[12.5px] leading-relaxed text-text-3">
                {isNative
                  ? connected
                    ? 'Runs automatically at this time, even when InOutly is closed. If one fails, you get a notification.'
                    : 'Tap “Back up now” once to connect Google Drive; after that it runs automatically, even when InOutly is closed.'
                  : 'Runs when InOutly is open at or after this time.'}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="gold" disabled={!configured || !!busy} onClick={() => void backupNow()} icon={<CloudArrowUp size={18} weight="bold" />}>
                {busy === 'drive' ? 'Backing up…' : 'Back up now'}
              </Button>
              <Button variant="solid" disabled={!configured || !!busy} onClick={() => void openDriveRestore()} icon={<CloudArrowDown size={18} weight="bold" />}>
                Restore
              </Button>
            </div>
            {configured && connected && (
              <button
                type="button"
                className="text-[13px] font-medium text-text-3 underline-offset-2 hover:underline"
                onClick={() => {
                  disconnectDrive();
                  set('driveConnected', false);
                  toast({ message: 'Google Drive disconnected' });
                }}
              >
                Disconnect Google Drive
              </button>
            )}
          </div>
        </div>

        {/* This device */}
        <SectionTitle>On this device</SectionTitle>
        <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
          <ListRow icon={<DownloadSimple size={20} weight="duotone" />} title="Save backup file" subtitle="Everything in one file — keep it safe or share it" onClick={() => void saveBackupFile()} />
          <ListRow icon={<UploadSimple size={20} weight="duotone" />} title="Restore from backup file" subtitle="Replaces the data on this phone" onClick={() => fileInput.current?.click()} />
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) await run('restore', async () => restoreFrom(await f.text(), f.name));
          }}
        />

        {/* Excel */}
        <SectionTitle>Excel</SectionTitle>
        <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
          <ListRow
            icon={<FileXls size={20} weight="duotone" />}
            title="Export everything to Excel"
            subtitle="All entries with the balance after each one"
            onClick={() =>
              void run('xlsx', async () => {
                const how = await exportExcel(data, { start: 0, end: Date.now() + 365 * 86_400_000, scope: null, currency, title: 'All entries · All accounts' });
                toast({ message: savedMessage('Excel file', how), tone: 'success' });
              })
            }
          />
          <ListRow icon={<FileArrowUp size={20} weight="duotone" />} title="Import from Excel" subtitle="Using the InOutly template" onClick={() => excelInput.current?.click()} />
          <ListRow
            icon={<DownloadSimple size={20} weight="duotone" />}
            title="Get Excel template"
            onClick={() =>
              void run('tpl', async () => {
                toast({ message: savedMessage('Template', await downloadTemplate()), tone: 'success' });
              })
            }
          />
          <ListRow icon={<FileArrowUp size={20} weight="duotone" />} title="Import from Money Manager" subtitle="Bring over your old history" onClick={() => push({ name: 'import' })} />
        </div>
        <input
          ref={excelInput}
          type="file"
          accept=".xlsx,.xls,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            await run('xlimport', async () => {
              const r = await importInOutlyExcel(f);
              feedback(r.imported ? 'success' : 'error');
              toast({ message: `Imported ${r.imported} entries${r.skipped ? ` · skipped ${r.skipped}` : ''}${r.errors[0] ? ` · ${r.errors[0]}` : ''}`, tone: r.imported ? 'success' : 'error' }, 6000);
            });
          }}
        />

        {/* History */}
        {history.length > 0 && (
          <>
            <SectionTitle>Backup history</SectionTitle>
            <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
              {history.map((h) => (
                <div key={h.id} className="flex items-start gap-3 px-4 py-3">
                  {h.ok ? <CheckCircle size={20} weight="fill" className="mt-0.5 text-in" aria-label="Succeeded" /> : <Warning size={20} weight="fill" className="mt-0.5 text-warn" aria-label="Failed" />}
                  <span className="flex-1">
                    <span className="block text-[14px] text-text">
                      {h.target === 'drive' ? 'Google Drive' : 'Backup file'} · {h.trigger}
                    </span>
                    <span className="block text-[12.5px] text-text-3">{h.message ?? friendlyDateTime(h.at)}</span>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Reset */}
        <SectionTitle>Reset</SectionTitle>
        <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
          <ListRow
            danger
            icon={<ClockCounterClockwise size={20} weight="duotone" />}
            title="Delete all entries"
            subtitle="Keeps your accounts and categories"
            onClick={async () => {
              const ok = await confirm({ title: 'Delete all entries?', body: `All ${data.entries.length + data.trash.length} entries and balance checks will be permanently deleted. Accounts and categories stay. This cannot be undone — save a backup first.`, confirmLabel: 'Delete entries', danger: true, typeToConfirm: 'DELETE' });
              if (!ok) return;
              await deleteAllEntries();
              feedback('delete');
              toast({ message: 'All entries deleted' });
            }}
          />
          <ListRow
            danger
            icon={<Warning size={20} weight="duotone" />}
            title="Complete reset"
            subtitle="Deletes everything and starts fresh"
            onClick={async () => {
              const ok = await confirm({ title: 'Reset InOutly completely?', body: 'Every entry, account, category, check and setting on this phone will be permanently deleted. Backups on Google Drive are not touched. This cannot be undone.', confirmLabel: 'Reset everything', danger: true, typeToConfirm: 'RESET' });
              if (!ok) return;
              await completeReset();
              await useSettings.getState().load();
              feedback('delete');
              toast({ message: 'InOutly has been reset' });
            }}
          />
        </div>
      </div>

      <Sheet open={driveFiles !== null} onClose={() => setDriveFiles(null)} title="Restore from Drive">
        {driveFiles?.length === 0 ? (
          <p className="py-8 text-center text-[14px] text-text-3">No backups found on Google Drive yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-surface hairline">
            {driveFiles?.map((f) => (
              <ListRow
                key={f.id}
                icon={<CloudArrowDown size={20} weight="duotone" />}
                title={friendlyDateTime(new Date(f.createdTime).getTime())}
                subtitle={f.size ? `${(Number(f.size) / 1024).toFixed(0)} KB` : f.name}
                onClick={() =>
                  void run('restore', async () => {
                    const text = await downloadBackup(f.id);
                    setDriveFiles(null);
                    await restoreFrom(text, friendlyDateTime(new Date(f.createdTime).getTime()));
                  })
                }
              />
            ))}
          </div>
        )}
      </Sheet>
      {dialog}
    </div>
  );
}
