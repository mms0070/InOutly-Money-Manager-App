import { ArrowCounterClockwise, Trash as TrashIcon } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { ScreenHeader } from '../components/layout/TopBar';
import { Button, IconButton } from '../components/ui/Button';
import { EmptyState } from '../components/ui/Controls';
import { TintIcon } from '../components/ui/Money';
import { useConfirm } from '../components/ui/Overlays';
import { useUI } from '../state/ui';
import { useData } from '../state/data';
import { useFmt } from '../state/settings';
import { deleteForever, restoreEntry } from '../db/repo';
import { feedback } from '../lib/feedback';
import { toast } from '../state/toast';
import { format, friendlyDateTime } from '../lib/dates';

export function TrashScreen() {
  const popScreen = useUI((s) => s.popScreen);
  const { trash, categoryById } = useData();
  const fmt = useFmt();
  const [confirm, dialog] = useConfirm();

  return (
    <div className="pb-16">
      <ScreenHeader
        title="Trash"
        onBack={popScreen}
        actions={
          trash.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-out"
              onClick={async () => {
                const ok = await confirm({ title: 'Empty the Trash?', body: `${trash.length === 1 ? '1 entry' : `${trash.length} entries`} will be permanently deleted. This cannot be undone.`, confirmLabel: 'Delete forever', danger: true });
                if (!ok) return;
                await deleteForever(trash.map((e) => e.id));
                feedback('delete');
              }}
            >
              Empty
            </Button>
          )
        }
      />
      <div className="px-5">
        {trash.length === 0 ? (
          <EmptyState icon={<TrashIcon size={30} weight="duotone" />} title="Trash is empty" body="Deleted entries wait here so you can restore them." />
        ) : (
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
            <AnimatePresence initial={false}>
              {trash.map((e) => {
                const c = e.categoryId ? categoryById.get(e.categoryId) : undefined;
                return (
                  <motion.div key={e.id} layout exit={{ opacity: 0, x: -30 }} className="flex items-center gap-3 px-4 py-3">
                    <TintIcon icon={e.type === 'transfer' ? 'transfer' : c?.icon ?? 'other'} color={c?.color ?? '#7C9CF2'} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] text-text">{e.note || c?.name || 'Entry'}</span>
                      <span className="block text-[12px] text-text-3">
                        {format(e.date, 'd MMM yyyy')} · deleted {friendlyDateTime(e.deletedAt)}
                      </span>
                    </span>
                    <span className={`tnum text-[14px] font-semibold ${e.type === 'in' ? 'text-in' : e.type === 'out' ? 'text-out' : 'text-transfer'}`}>
                      {e.type === 'in' ? '+' : e.type === 'out' ? '−' : ''}
                      {fmt.num(e.amount)}
                    </span>
                    <IconButton
                      label="Restore"
                      className="text-gold"
                      onClick={async () => {
                        await restoreEntry(e.id);
                        feedback('undo');
                        toast({ message: 'Entry restored', tone: 'success' });
                      }}
                    >
                      <ArrowCounterClockwise size={20} weight="bold" />
                    </IconButton>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
      {dialog}
    </div>
  );
}
