import { motion } from 'motion/react';
import { CaretRight, CheckCircle, ClockCounterClockwise, DownloadSimple, FileArrowUp, FileXls, UploadSimple, Warning } from '@phosphor-icons/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRef } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { ListRow, SectionTitle } from '../components/ui/Controls';
import { useConfirm } from '../components/ui/Overlays';
import { DriveChip, DriveGlyph } from '../components/backup/DriveStatus';
import { useUI } from '../state/ui';
import { useData } from '../state/data';
import { useSettings, useSetting } from '../state/settings';
import { toast } from '../state/toast';
import { db, uid } from '../db/db';
import { completeReset, deleteAllEntries } from '../db/repo';
import { backupFileName, createBackup } from '../backup/backupFile';
import { useDriveStatus } from '../backup/driveSession';
import { confirmAndRestore } from '../backup/restoreFlow';
import { exportExcel } from '../backup/exporters';
import { saveFile, savedMessage } from '../native/platform';
import { downloadTemplate, importInOutlyExcel } from '../backup/excelImport';
import { feedback } from '../lib/feedback';
import { friendlyDateTime } from '../lib/dates';

export function BackupScreen() {
  const data = useData();
  const popScreen = useUI((s) => s.popScreen);
  const push = useUI((s) => s.push);
  const set = useSettings((s) => s.set);
  const currency = useSetting('currency');
  const drive = useDriveStatus();
  const history = useLiveQuery(() => db.backups.orderBy('at').reverse().limit(10).toArray(), []) ?? [];
  const [confirm, dialog] = useConfirm();
  const fileInput = useRef<HTMLInputElement>(null);
  const excelInput = useRef<HTMLInputElement>(null);

  const run = async (_key: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      feedback('error');
      toast({ message: (e as Error).message || 'Something went wrong', tone: 'error' });
    }
  };

  const restoreFrom = (text: string, label: string) => confirmAndRestore(confirm, text, label);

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
        <motion.button
          type="button"
          whileTap={{ scale: 0.985 }}
          onClick={() => push({ name: 'drive' })}
          className="flex w-full items-center gap-3.5 rounded-[var(--radius-card)] bg-surface p-4 text-left hairline hover:bg-surface-2"
        >
          <DriveGlyph st={drive} size={50} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-[16px] font-semibold text-text">Google Drive</span>
              <DriveChip st={drive} />
            </span>
            <span className="mt-1 block text-[13px] text-text-2">{drive.headline}</span>
            <span className="block truncate text-[12px] text-text-3">{drive.detail}</span>
          </span>
          <CaretRight size={16} className="shrink-0 text-text-3" aria-hidden />
        </motion.button>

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

      {dialog}
    </div>
  );
}
