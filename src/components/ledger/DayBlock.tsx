import { motion } from 'motion/react';
import { CheckCircle, Warning } from '@phosphor-icons/react';
import { forwardRef, Fragment } from 'react';
import type { Checkpoint } from '../../db/types';
import type { AccountScope, DayGroup } from '../../lib/ledger';
import { format, isToday } from '../../lib/dates';
import { useFmt } from '../../state/settings';
import { useData } from '../../state/data';
import { balanceAt } from '../../lib/ledger';
import { EntryRow } from './EntryRow';

/**
 * A day in the book, newest first:
 *   header (date · In · Out) → Closing balance → entries (latest first, each with Bal) → Opening balance
 */
export const DayBlock = forwardRef<HTMLDivElement, { group: DayGroup; scope: AccountScope; checkpoints?: Checkpoint[]; highlight?: boolean }>(
  function DayBlock({ group, scope, checkpoints = [], highlight }, ref) {
    const fmt = useFmt();
    const today = isToday(group.dayStart);
    // Interleave checkpoints by time (newest first).
    const cps = [...checkpoints].sort((a, b) => b.date - a.date);

    return (
      <motion.section
        ref={ref}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className={`overflow-hidden rounded-[var(--radius-card)] bg-surface hairline ${highlight ? 'shadow-[inset_0_0_0_1.5px_var(--gold)]' : ''}`}
        aria-label={format(group.dayStart, 'EEEE d MMMM yyyy')}
      >
        <header className="flex items-center gap-3 px-4 pb-2.5 pt-3.5">
          <span className="tnum font-serif text-[30px] font-semibold leading-none text-text">{format(group.dayStart, 'dd')}</span>
          <span className="flex flex-col">
            <span className={`w-fit rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${today ? 'bg-gold text-on-gold' : 'bg-surface-3 text-text-2'}`}>
              {today ? 'Today' : format(group.dayStart, 'EEE')}
            </span>
            <span className="mt-0.5 text-[12px] text-text-3">{format(group.dayStart, 'MMM yyyy')}</span>
          </span>
          <span className="ml-auto flex flex-col items-end gap-0.5 text-[13px]">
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
          {group.rows.map((row, i) => {
            const before = cps.filter((c) => c.date >= row.entry.date && (i === 0 || c.date < group.rows[i - 1].entry.date));
            return (
              <Fragment key={row.entry.id}>
                {before.map((c) => (
                  <CheckpointLine key={c.id} cp={c} />
                ))}
                <EntryRow row={row} scope={scope} />
              </Fragment>
            );
          })}
          {cps
            .filter((c) => c.date < group.rows[group.rows.length - 1].entry.date)
            .map((c) => (
              <CheckpointLine key={c.id} cp={c} />
            ))}
        </div>

        <BalanceLine label="Opening balance" value={group.opening} />
      </motion.section>
    );
  },
);

function BalanceLine({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  const fmt = useFmt();
  return (
    <div className={`flex items-center justify-between px-4 py-2.5 ${strong ? 'bg-gold-soft' : 'bg-surface-2'}`}>
      <span className={`text-[12.5px] font-semibold uppercase tracking-[0.1em] ${strong ? 'text-gold' : 'text-text-3'}`}>{label}</span>
      <span className={`tnum text-[14.5px] font-semibold ${strong ? 'text-text' : 'text-text-2'}`}>{fmt.money(value)}</span>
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
