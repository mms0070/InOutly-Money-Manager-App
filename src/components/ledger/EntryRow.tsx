import { ArrowRight, SealCheck } from '@phosphor-icons/react';
import { memo, useState, type CSSProperties } from 'react';
import type { LedgerRow, AccountScope } from '../../lib/ledger';
import { balanceAfter, deltaFor } from '../../lib/ledger';
import { useData } from '../../state/data';
import { useFmt } from '../../state/settings';
import { useUI } from '../../state/ui';
import { TintIcon } from '../ui/Money';

/**
 * One ledger line: icon · note · category/account · amount · balance after this entry.
 * The running balance on every row is a core requirement (statement reconciliation).
 */
export const EntryRow = memo(function EntryRow({ row, scope, showDate }: { row: LedgerRow; scope: AccountScope; showDate?: string }) {
  const { categoryById, accountById } = useData();
  const fmt = useFmt();
  const openEntry = useUI((s) => s.openEntry);
  const e = row.entry;
  const category = e.categoryId ? categoryById.get(e.categoryId) : undefined;
  const from = accountById.get(e.accountId);
  const to = e.toAccountId ? accountById.get(e.toAccountId) : undefined;

  const delta = deltaFor(e, scope);
  const kind = e.type === 'transfer' ? (delta > 0 ? 'in' : delta < 0 ? 'out' : 'transfer') : e.type;
  const title = e.note || (e.adjustment ? 'Balance adjustment' : e.type === 'transfer' ? 'Transfer' : category?.name ?? 'Entry');
  const icon = e.adjustment ? 'adjustment' : e.type === 'transfer' ? 'transfer' : category?.icon ?? 'other';
  const color = e.adjustment ? '#9A9488' : e.type === 'transfer' ? '#7C9CF2' : category?.color ?? '#9A9488';
  const balance = balanceAfter(row, scope);
  const sign = kind === 'in' ? '+' : kind === 'out' ? '−' : '';
  const amountClass = kind === 'in' ? 'text-in' : kind === 'out' ? 'text-out' : 'text-transfer';
  // Saved a moment ago: let the eye find it.
  const [fresh] = useState(() => Date.now() - e.createdAt < 2500);

  return (
    <button
      type="button"
      onClick={() => openEntry({ editId: e.id })}
      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-[background-color,scale] duration-150 hover:bg-surface-2 active:scale-[0.985] ${fresh ? 'fresh' : ''}`}
      style={fresh ? ({ '--fresh': `var(--${kind})` } as CSSProperties) : undefined}
      aria-label={`${title}, ${sign === '+' ? 'in' : sign === '−' ? 'out' : 'transfer'} ${fmt.money(e.amount)}, balance after ${fmt.money(balance)}`}
    >
      <TintIcon icon={icon} color={color} size={40} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[15.5px] font-medium text-text">{title}</span>
          {e.verified && <SealCheck size={15} weight="fill" className="shrink-0 text-in" aria-label="Verified" />}
        </span>
        <span className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-text-3">
          {showDate && <span className="shrink-0">{showDate} ·</span>}
          {e.type === 'transfer' ? (
            <>
              <span className="truncate">{from?.name}</span>
              <ArrowRight size={11} className="shrink-0" aria-hidden />
              <span className="truncate">{to?.name}</span>
            </>
          ) : (
            <span className="truncate">
              {e.adjustment ? 'Adjustment' : category?.name}
              {from ? ` · ${from.name}` : ''}
            </span>
          )}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className={`tnum block text-[15.5px] font-semibold ${amountClass}`}>
          {sign}
          {fmt.num(e.amount)}
        </span>
        <span className="tnum mt-0.5 block text-[12.5px] text-text-3">
          Bal <span className="text-text-2">{`${balance < 0 ? '−' : ''}${fmt.num(balance)}`}</span>
        </span>
      </span>
    </button>
  );
});
