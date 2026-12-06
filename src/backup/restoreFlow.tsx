import type { ConfirmOptions } from '../components/ui/Overlays';
import { useSettings } from '../state/settings';
import { toast } from '../state/toast';
import { feedback } from '../lib/feedback';
import { parseBackup, restoreBackup } from './backupFile';

/** Shows what a backup holds, asks before replacing everything, then restores it. */
export async function confirmAndRestore(confirm: (o: ConfirmOptions) => Promise<boolean>, text: string, label: string): Promise<void> {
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
}
