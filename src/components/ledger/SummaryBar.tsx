import { ArrowDownLeft, ArrowUpRight } from '@phosphor-icons/react';
import { useFmt } from '../../state/settings';
import { FitFigure } from '../ui/Money';

/** In · Out on top, the balance on its own full-width row so large figures never get cut off. */
export function SummaryBar({ inAmt, outAmt, balance, balanceLabel = 'Balance' }: { inAmt: number; outAmt: number; balance: number; balanceLabel?: string }) {
  const fmt = useFmt();
  const total = inAmt + outAmt;
  return (
    <div className="card overflow-hidden">
      <div className="grid grid-cols-2 gap-3 px-4 pb-3 pt-3.5">
        <Cell label="In" value={fmt.plus(inAmt)} tone="in" />
        <Cell label="Out" value={fmt.minus(outAmt)} tone="out" />
      </div>
      {/* How In and Out compare, at a glance */}
      <div className="mx-4 mb-3.5 flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-surface-3" aria-hidden>
        {total > 0 && (
          <>
            <span className="bg-in transition-[flex-grow] duration-500 ease-out" style={{ flexGrow: inAmt / total, flexBasis: 0 }} />
            <span className="bg-out transition-[flex-grow] duration-500 ease-out" style={{ flexGrow: outAmt / total, flexBasis: 0 }} />
          </>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 bg-gold-soft px-4 py-3">
        <span className="text-[14px] font-medium text-gold">{balanceLabel}</span>
        <span className="tnum text-[17px] font-semibold text-text">{fmt.money(balance)}</span>
      </div>
    </div>
  );
}

function Cell({ label, value, tone }: { label: string; value: string; tone: 'in' | 'out' }) {
  const I = tone === 'in' ? ArrowDownLeft : ArrowUpRight;
  return (
    <div className={`@container min-w-0 ${tone === 'out' ? 'text-right' : ''}`}>
      <p className={`flex items-center gap-1 text-[13px] text-text-3 ${tone === 'out' ? 'justify-end' : ''}`}>
        <I size={13} weight="bold" className={tone === 'in' ? 'text-in' : 'text-out'} aria-hidden />
        {label}
      </p>
      <FitFigure text={value} max={17} className={`mt-0.5 font-semibold ${tone === 'in' ? 'text-in' : 'text-out'}`} />
    </div>
  );
}
