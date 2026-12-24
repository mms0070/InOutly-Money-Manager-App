import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle, Warning } from '@phosphor-icons/react';
import { memo, type CSSProperties } from 'react';
import type { Checkpoint } from '../../db/types';
import type { AccountScope, DayGroup } from '../../lib/ledger';
import { format, isToday } from '../../lib/dates';
import { useFmt } from '../../state/settings';
import { useData } from '../../state/data';
import { balanceAt } from '../../lib/ledger';
import { EntryRow } from './EntryRow';

const NONE: Checkpoint[] = [];

/**
 * A day in the book, newest first:
 *   header (date · In · Out) → Closing balance → entries (latest first, each with Bal) → Opening balance
 */
export const DayBlock = memo(
  function DayBlock({ group, scope, checkpoints = NONE, highlight, index = 0 }: { group: DayGroup; scope: AccountScope; checkpoints?: Checkpoint[]; highlight?: boolean; index?: number }) {
    const fmt = useFmt();
    const today = isToday(group.dayStart);
    // Interleave checkpoints by time (newest first).
    const cps = [...checkpoints].sort((a, b) => b.date - a.date);

    return (
      <section
        data-day={group.key}
        className="card rise relative scroll-mt-[calc(env(safe-area-inset-top)+76px)] overflow-clip"
        style={{ '--i': Math.min(index, 6) } as CSSProperties}
        aria-label={format(group.dayStart, 'EEEE d MMMM yyyy')}
      >
        <AnimatePresence>
          {highlight && (
            <motion.span
              className="pointer-events-none absolute inset-0 z-20 rounded-[var(--radius-card)] shadow-[inset_0_0_0_2px_var(--gold)]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.5 } }}
              aria-hidden
            />
          )}
        </AnimatePresence>
        {/* The date stays in view while a long day scrolls */}
        <header className="day-head sticky z-10 flex items-center gap-3 px-4 pb-2.5 pt-3">
          <span className={`tnum min-w-[38px] font-serif text-[32px] font-semibold leading-none ${today ? 'text-gold' : 'text-text'}`}>{format(group.dayStart, 'd')}</span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[15px] font-semibold text-text">{today ? 'Today' : format(group.dayStart, 'EEEE')}</span>
            <span className="text-[13px] text-text-3">{format(group.dayStart, today ? 'EEE, MMM yyyy' : 'MMM yyyy')}</span>
          </span>
          <span className="ml-auto flex shrink-0 flex-col items-end gap-0.5 text-[13.5px] font-medium">
            <span className="tnum text-in">
              <span className="text-text-3">In </span>
              {fmt.num(group.in)}
            </span>
            <span className="tnum text-out">
              <span className="text-text-3">Out </span>
              {fmt.num(group.out)}
            </span>
          </span>
        </header>

        <BalanceLine label="Closing balance" value={group.closing} strong />

        <div className="divide-y divide-[var(--border)]">
          <AnimatePresence initial={false}>
            {group.rows.map((row, i) => {
              const before = cps.filter((c) => c.date >= row.entry.date && (i === 0 || c.date < group.rows[i - 1].entry.date));
              return (
                <motion.div
                  key={row.entry.id}
                  className="overflow-hidden"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.26, ease: [0.2, 0, 0, 1] }}
                >
                  {before.map((c) => (
                    <CheckpointLine key={c.id} cp={c} />
                  ))}
                  <EntryRow row={row} scope={scope} />
                </motion.div>
              );
            })}
          </AnimatePresence>
          {cps
            .filter((c) => c.date < group.rows[group.rows.length - 1].entry.date)
            .map((c) => (
              <CheckpointLine key={c.id} cp={c} />
            ))}
        </div>

        <BalanceLine label="Opening balance" value={group.opening} />
      </section>
    );
  },
);

function BalanceLine({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  const fmt = useFmt();
  return (
    <div className={`flex items-center justify-between gap-3 px-4 py-2.5 ${strong ? 'bg-gold-soft' : 'border-t border-border'}`}>
      <span className={`text-[14px] font-medium ${strong ? 'text-gold' : 'text-text-3'}`}>{label}</span>
      <span className={`tnum text-[15px] font-semibold ${strong ? 'text-text' : 'text-text-2'}`}>{fmt.money(value)}</span>
    </div>
  );
}

function CheckpointLine({ cp }: { cp: Checkpoint }) {
  const fmt = useFmt();
  const { ledger, accountById } = useData();
  const diff = cp.statementBalance - balanceAt(ledger, cp.date, cp.accountId);
  const ok = Math.abs(diff) < 1;
  return (
    <div className={`flex items-center gap-2.5 px-4 py-2.5 text-[13px] ${ok ? 'bg-in-soft text-in' : 'bg-warn-soft text-warn'}`}>
      {ok ? <CheckCircle size={18} weight="fill" aria-hidden /> : <Warning size={18} weight="fill" aria-hidden />}
      <span className="flex-1 font-medium">
        {ok ? 'Matched with statement' : `Off by ${fmt.money(Math.abs(diff))}`} · {accountById.get(cp.accountId)?.name}
      </span>
      <span className="tnum font-semibold">{fmt.money(cp.statementBalance)}</span>
    </div>
  );
}
