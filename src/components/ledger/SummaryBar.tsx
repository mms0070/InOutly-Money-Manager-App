import { useFmt } from '../../state/settings';

/** In · Out on top, the balance on its own full-width row so large figures never get cut off. */
export function SummaryBar({ inAmt, outAmt, balance, balanceLabel = 'Balance' }: { inAmt: number; outAmt: number; balance: number; balanceLabel?: string }) {
  const fmt = useFmt();
  return (
    <div className="overflow-hidden rounded-2xl bg-surface hairline">
      <div className="grid grid-cols-2">
        <Cell label="In" value={`+${fmt.num(inAmt)}`} className="text-in" />
        <Cell label="Out" value={`−${fmt.num(outAmt)}`} className="text-out" divider />
      </div>
      <div className="flex items-center justify-between border-t border-border bg-gold-soft px-4 py-2.5">
        <span className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-gold">{balanceLabel}</span>
        <span className="tnum text-[16px] font-semibold text-text">{fmt.money(balance)}</span>
      </div>
    </div>
  );
}

function Cell({ label, value, className, divider }: { label: string; value: string; className: string; divider?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-2 px-4 py-2.5 ${divider ? 'border-l border-border' : ''}`}>
      <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-text-3">{label}</p>
      <p className={`tnum text-[14.5px] font-semibold ${className}`}>{value}</p>
    </div>
  );
}
