import { motion } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, CaretDown, CaretLeft, CaretRight, ChartDonut, FileCsv, FilePdf, FileXls, TrendDown, TrendUp } from '@phosphor-icons/react';
import { useMemo, useState, type ReactNode } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { IconButton } from '../components/ui/Button';
import { Segmented } from '../components/ui/Segmented';
import { SectionTitle, EmptyState } from '../components/ui/Controls';
import { TintIcon } from '../components/ui/Money';
import { RollingMoney } from '../components/ui/Rolling';
import { SlideSwap } from '../components/ui/SlideSwap';
import { SpendRing, type Slice } from '../components/charts/SpendRing';
import { FlowBars } from '../components/charts/FlowBars';
import { TrendChart } from '../components/charts/TrendChart';
import { Sheet } from '../components/ui/Sheet';
import { ScopeChips } from '../components/ledger/ScopeChips';
import { EntryRow } from '../components/ledger/EntryRow';
import { useData } from '../state/data';
import { useFmt, useSetting } from '../state/settings';
import { useUI } from '../state/ui';
import { balanceAt, rowsInRange, summarize, type PeriodSummary } from '../lib/ledger';
import { ExportSheet, type ExportFormat } from '../components/reports/ExportSheet';
import { press } from '../lib/motion';
import { pctChange } from '../lib/money';
import { addDays, addMonths, endOfMonth, format, fromInputDate, periodCaption, periodFor, periodLabel, shiftPeriod, startOfDay, startOfMonth, toInputDate, weeksOfMonth, endOfDay, type Period, type PeriodKind } from '../lib/dates';
import { feedback } from '../lib/feedback';
import type { Category } from '../db/types';

type Kind = Exclude<PeriodKind, 'week'>;

const KINDS: { value: Kind; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'last7', label: '7 days' },
  { value: 'last30', label: '30 days' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
  { value: 'custom', label: 'Custom' },
];

export function ReportsScreen() {
  const data = useData();
  const { ledger, categoryById } = data;
  const scope = useUI((s) => s.scope);
  const weekStartsOn = useSetting('weekStartsOn');
  const [period, setPeriod] = useState<Period>(() => periodFor('month', Date.now(), weekStartsOn));
  const [side, setSide] = useState<'out' | 'in'>('out');
  const [openCat, setOpenCat] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [lastFormat, setLastFormat] = useState<ExportFormat>('pdf');

  const setKind = (k: Kind) => {
    // Custom starts from the dates on screen, ready to adjust.
    if (k === 'custom') setPeriod({ kind: 'custom', start: period.start, end: Math.min(period.end, endOfDay(Date.now()).getTime()) });
    else setPeriod(periodFor(k, Date.now(), weekStartsOn));
  };

  const setRange = (start: number, end: number) => {
    const [a, b] = start <= end ? [start, end] : [end, start];
    setPeriod({ kind: 'custom', start: startOfDay(a).getTime(), end: endOfDay(b).getTime() });
  };

  const now = Date.now();
  const firstEntryAt = ledger.rows[0]?.entry.date ?? now;
  const quickRanges = [
    { label: 'Last month', start: startOfMonth(addMonths(now, -1)).getTime(), end: endOfMonth(addMonths(now, -1)).getTime() },
    { label: 'Last 3 months', start: startOfMonth(addMonths(now, -2)).getTime(), end: now },
    { label: 'This year', start: new Date(new Date(now).getFullYear(), 0, 1).getTime(), end: now },
    { label: 'All time', start: firstEntryAt, end: now },
  ];

  const s = useMemo(() => summarize(ledger, period.start, period.end, scope), [ledger, period, scope]);
  // A period still in progress is compared with the same stretch of the previous period.
  const prev = useMemo(() => {
    const p = shiftPeriod(period, -1, weekStartsOn);
    const now = Date.now();
    const inProgress = period.start <= now && period.end > now;
    const end = inProgress ? Math.min(p.end, p.start + (now - period.start)) : p.end;
    return summarize(ledger, p.start, end, scope);
  }, [ledger, period, scope, weekStartsOn]);

  const breakdown = useMemo(() => {
    const map = side === 'out' ? s.outByCategory : s.inByCategory;
    const total = side === 'out' ? s.out : s.in;
    return [...map.entries()]
      .map(([id, v]) => ({ id, value: v, pct: total ? (v / total) * 100 : 0, cat: categoryById.get(id) }))
      .sort((a, b) => b.value - a.value);
  }, [s, side, categoryById]);

  const bars = useMemo(() => buildBuckets(period, weekStartsOn).map((b) => {
    const x = summarize(ledger, b.start, b.end, scope);
    return { label: b.label, title: b.title, in: x.in, out: x.out };
  }), [ledger, period, scope, weekStartsOn]);

  const trend = useMemo(() => {
    if (period.kind === 'day') return [];
    const days = Math.min(Math.round((period.end - period.start) / 86_400_000) + 1, 370);
    const step = days > 62 ? 7 : 1;
    const out: { at: number; value: number }[] = [];
    for (let i = 0; i < days; i += step) {
      const d = Math.min(endOfDay(addDays(period.start, i)).getTime(), period.end);
      if (d > Date.now() + 86_400_000) break;
      out.push({ at: d, value: balanceAt(ledger, d, scope) });
    }
    return out;
  }, [ledger, period, scope]);

  const openExport = (kind: ExportFormat) => {
    feedback('toggle');
    setLastFormat(kind);
    setExporting(kind);
  };

  // Biggest single spends in the period.
  const topOut = useMemo(
    () =>
      rowsInRange(ledger, period.start, period.end, scope)
        .filter((r) => r.entry.type === 'out' && !r.entry.adjustment)
        .sort((a, b) => b.entry.amount - a.entry.amount)
        .slice(0, 5),
    [ledger, period, scope],
  );

  // Days so far in the period (a period still running counts up to today).
  const daysSoFar = Math.max(1, Math.ceil((Math.min(period.end, now) - period.start) / 86_400_000));

  const catRows = useMemo(
    () => (openCat ? rowsInRange(ledger, period.start, period.end, scope).filter((r) => r.entry.categoryId === openCat && !r.entry.adjustment).reverse() : []),
    [openCat, ledger, period, scope],
  );

  return (
    <div className="pb-36">
      <TopBar title="Reports" />
      <div className="space-y-3 px-5 pt-1">
        <Segmented<Kind> label="Report period" value={period.kind as Kind} onChange={setKind} size="sm" options={KINDS} />
        <ScopeChips />
        {period.kind === 'custom' ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <DateInput label="From" value={period.start} onChange={(t) => setRange(t, period.end)} />
              <DateInput label="To" value={period.end} onChange={(t) => setRange(period.start, t)} />
            </div>
            <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
              {quickRanges.map((q) => (
                <motion.button
                  key={q.label}
                  type="button"
                  whileTap={press}
                  onClick={() => {
                    feedback('toggle');
                    setRange(q.start, q.end);
                  }}
                  className="hit relative h-10 shrink-0 rounded-full bg-surface px-4 text-[14px] font-semibold text-text-2 hairline hover:text-text"
                >
                  {q.label}
                </motion.button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <IconButton label="Previous period" onClick={() => setPeriod(shiftPeriod(period, -1, weekStartsOn))}>
              <CaretLeft size={20} weight="bold" />
            </IconButton>
            <SlideSwap id={period.start} className="min-w-0 text-center">
              <h2 className="truncate font-serif text-[20px] font-semibold text-text">{periodLabel(period)}</h2>
              {periodCaption(period) && <p className="text-[13px] text-text-3">{periodCaption(period)}</p>}
            </SlideSwap>
            <IconButton label="Next period" disabled={period.end >= Date.now()} className="disabled:opacity-30" onClick={() => setPeriod(shiftPeriod(period, 1, weekStartsOn))}>
              <CaretRight size={20} weight="bold" />
            </IconButton>
          </div>
        )}

        <PeriodCard s={s} prev={prev} before={BEFORE[period.kind]} scoped={scope !== null} days={daysSoFar} />

        <SectionTitle>Where the money {side === 'out' ? 'went' : 'came from'}</SectionTitle>
        <Breakdown side={side} onSide={setSide} items={breakdown} total={side === 'out' ? s.out : s.in} onOpen={setOpenCat} />

        {bars.length > 1 && (
          <>
            <SectionTitle>In vs Out</SectionTitle>
            <FlowCard bars={bars} />
          </>
        )}

        {trend.length > 1 && (
          <>
            <SectionTitle>Balance</SectionTitle>
            <TrendCard points={trend} />
          </>
        )}

        {topOut.length > 0 && (
          <>
            <SectionTitle>Biggest spends</SectionTitle>
            <div className="card divide-y divide-[var(--border)] overflow-hidden">
              {topOut.map((r) => (
                <EntryRow key={r.entry.id} row={r} scope={scope} showDate={format(r.entry.date, 'd MMM')} />
              ))}
            </div>
          </>
        )}

        <SectionTitle>Export this report</SectionTitle>
        <div className="grid grid-cols-3 gap-2.5">
          <ExportTile label="PDF" note="To print" icon={<FilePdf size={26} weight="duotone" className="text-out" />} onClick={() => openExport('pdf')} />
          <ExportTile label="Excel" note="To edit" icon={<FileXls size={26} weight="duotone" className="text-in" />} onClick={() => openExport('xlsx')} />
          <ExportTile label="CSV" note="Plain data" icon={<FileCsv size={26} weight="duotone" className="text-gold" />} onClick={() => openExport('csv')} />
        </div>
      </div>

      <ExportSheet open={exporting !== null} onClose={() => setExporting(null)} period={period} scope={scope} initialFormat={exporting ?? lastFormat} />

      <Sheet open={!!openCat} onClose={() => setOpenCat(null)} title={openCat ? categoryById.get(openCat)?.name ?? 'Category' : ''}>
        <p className="mb-2.5 text-[14px] text-text-3">
          {periodLabel(period)} · {catRows.length} {catRows.length === 1 ? 'entry' : 'entries'}
        </p>
        <div className="card divide-y divide-[var(--border)] overflow-hidden">
          {catRows.map((r) => (
            <EntryRow key={r.entry.id} row={r} scope={scope} showDate={format(r.entry.date, 'd MMM')} />
          ))}
        </div>
      </Sheet>
    </div>
  );
}

/** What the previous period is called in "12% vs …". */
const BEFORE: Record<PeriodKind, string> = { day: 'day before', week: 'last week', last7: '7 days before', last30: '30 days before', month: 'last month', year: 'last year', custom: 'before' };

/** The period as a statement: what came in and went out, then opening, net and closing. */
function PeriodCard({ s, prev, before, scoped, days }: { s: PeriodSummary; prev: PeriodSummary; before: string; scoped: boolean; days: number }) {
  const fmt = useFmt();
  const saved = s.in > 0 ? Math.round((s.net / s.in) * 100) : null;
  const total = s.in + s.out;
  return (
    <section className="card overflow-hidden" aria-label="Summary">
      <div className="grid grid-cols-2 gap-3 px-4 pt-4">
        <Fig label="Total in" value={s.in} tone="in" change={pctChange(s.in, prev.in)} before={before} />
        <Fig label="Total out" value={s.out} tone="out" change={pctChange(s.out, prev.out)} before={before} />
      </div>
      <div className="mx-4 mt-3.5 flex h-2 gap-[2px] overflow-hidden rounded-full bg-surface-3" aria-hidden>
        {total > 0 && (
          <>
            <span className="bg-in transition-[flex-grow] duration-500 ease-out" style={{ flexGrow: s.in / total, flexBasis: 0 }} />
            <span className="bg-out transition-[flex-grow] duration-500 ease-out" style={{ flexGrow: s.out / total, flexBasis: 0 }} />
          </>
        )}
      </div>
      <dl className="mt-3 text-[15px]">
        <Line label="Opening balance">{fmt.money(s.opening)}</Line>
        <Line label="Net">
          <span className={s.net >= 0 ? 'text-in' : 'text-out'}>{fmt.money(s.net, 'always')}</span>
        </Line>
        {scoped && (s.transfersIn > 0 || s.transfersOut > 0) && (
          <Line label="Transfers">
            +{fmt.num(s.transfersIn)} / −{fmt.num(s.transfersOut)}
          </Line>
        )}
        {s.adjustments !== 0 && <Line label="Adjustments">{fmt.money(s.adjustments, 'always')}</Line>}
        <div className="mt-1.5 flex items-center justify-between gap-3 bg-gold-soft px-4 py-3">
          <dt className="font-medium text-gold">Closing balance</dt>
          <dd className="tnum text-[18px] font-semibold text-text">{fmt.money(s.closing)}</dd>
        </div>
      </dl>
      <div className="flex divide-x divide-[var(--border)] py-3 text-center">
        {s.out > 0 && days > 1 && <Fact label="Spent per day">{fmt.num(Math.round(s.out / days / 100) * 100)}</Fact>}
        {saved !== null && <Fact label={saved >= 0 ? 'Saved' : 'Overspent'}>{Math.abs(saved)}%</Fact>}
        <Fact label={s.count === 1 ? 'Entry' : 'Entries'}>{s.count}</Fact>
      </div>
    </section>
  );
}

function Fig({ label, value, tone, change, before }: { label: string; value: number; tone: 'in' | 'out'; change: number | null; before: string }) {
  const up = (change ?? 0) > 0;
  // More money in is good news, more money out is not.
  const good = tone === 'in' ? up : !up;
  const I = tone === 'in' ? ArrowDownLeft : ArrowUpRight;
  return (
    <div className="@container min-w-0">
      <p className="flex items-center gap-1.5 text-[14px] text-text-3">
        <I size={14} weight="bold" className={tone === 'in' ? 'text-in' : 'text-out'} aria-hidden />
        {label}
      </p>
      <p className={`mt-1 h-[27px] font-semibold ${tone === 'in' ? 'text-in' : 'text-out'}`}>
        <RollingMoney value={value} still maxSize={22} />
      </p>
      {change !== null && Math.abs(change) >= 0.5 && (
        <p className={`mt-0.5 flex items-center gap-[3px] text-[clamp(12px,3.6vw,13px)] font-medium ${good ? 'text-in' : 'text-out'}`}>
          {up ? <TrendUp size={14} weight="bold" aria-hidden /> : <TrendDown size={14} weight="bold" aria-hidden />}
          <span className="tnum">{Math.abs(change).toFixed(0)}%</span>
          <span className="truncate font-normal text-text-3">vs {before}</span>
        </p>
      )}
    </div>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 py-1.5">
      <dt className="text-text-3">{label}</dt>
      <dd className="tnum font-semibold text-text">{children}</dd>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 flex-1 px-2">
      <p className="tnum truncate text-[16px] font-semibold text-text">{children}</p>
      <p className="mt-0.5 text-[13px] text-text-3">{label}</p>
    </div>
  );
}

interface Share {
  id: string;
  value: number;
  pct: number;
  cat?: Category;
}

const REST = '__rest';
/** Slices in the ring before the small ones are put together, and rows before "Show all". */
const TOP = 6;
const pctText = (p: number) => (p > 0 && p < 1 ? '<1%' : `${p.toFixed(0)}%`);
const ink = (color?: string) => `color-mix(in srgb, ${color ?? '#9A9488'} var(--chart-ink), #17140e)`;

/** Ring of the biggest categories, then every category ranked. Tap a slice to read it, a row to see its entries. */
function Breakdown({ side, onSide, items, total, onOpen }: { side: 'in' | 'out'; onSide: (s: 'in' | 'out') => void; items: Share[]; total: number; onOpen: (id: string) => void }) {
  const fmt = useFmt();
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  const slices = useMemo(() => {
    const top = items.length > TOP + 1 ? items.slice(0, TOP) : items;
    const out: Slice[] = top.map((b) => ({ id: b.id, value: b.value, color: ink(b.cat?.color), label: b.cat?.name ?? 'Uncategorised' }));
    const rest = items.slice(top.length).reduce((sum, b) => sum + b.value, 0);
    if (rest > 0) out.push({ id: REST, value: rest, color: 'color-mix(in srgb, var(--text-3) 55%, transparent)', label: 'Everything else' });
    return out;
  }, [items]);
  const focus = slices.find((x) => x.id === picked);
  const rows = all ? items : items.slice(0, TOP);

  return (
    <div className="card p-4">
      <Segmented
        label="Breakdown side"
        size="sm"
        value={side}
        onChange={(v) => {
          setPicked(null);
          onSide(v);
        }}
        options={[
          { value: 'out', label: 'Money out', tone: 'out' },
          { value: 'in', label: 'Money in', tone: 'in' },
        ]}
      />
      {items.length === 0 ? (
        <EmptyState icon={<ChartDonut size={30} weight="duotone" />} title="Nothing to show" body={`No money ${side} in this period.`} />
      ) : (
        <>
          <div className="py-5">
            <SpendRing
              slices={slices}
              selected={focus ? focus.id : null}
              onSelect={(id) => {
                feedback('tap');
                setPicked(id);
              }}
              label={`Money ${side} by category: ${slices.map((x) => `${x.label} ${pctText((x.value / total) * 100)}`).join(', ')}`}
            >
              <div className="@container w-full">
                <p key={focus?.id ?? side} className="roll-in truncate text-[14px] text-text-3">
                  {focus ? focus.label : side === 'out' ? 'Money out' : 'Money in'}
                </p>
                <p className="mt-0.5 flex h-[32px] items-center justify-center font-semibold text-text">
                  <RollingMoney value={focus ? focus.value : total} still maxSize={25} />
                </p>
                <p className="tnum text-[14px] font-medium text-text-2">{focus ? pctText((focus.value / total) * 100) : `${items.length} ${items.length === 1 ? 'category' : 'categories'}`}</p>
              </div>
            </SpendRing>
          </div>
          <ul className="-mx-4 border-t border-border">
            {rows.map((b, i) => (
              <li key={b.id} className={i ? 'border-t border-border' : ''}>
                <button
                  type="button"
                  onClick={() => onOpen(b.id)}
                  className={`flex min-h-[64px] w-full items-center gap-3 px-4 text-left transition-colors hover:bg-surface-2 ${b.id === focus?.id ? 'bg-gold-soft' : ''}`}
                >
                  <TintIcon icon={b.cat?.icon ?? 'other'} color={b.cat?.color ?? '#9A9488'} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[15px] font-medium text-text">{b.cat?.name ?? 'Uncategorised'}</span>
                      <span className="tnum shrink-0 text-[15px] font-semibold text-text">{fmt.money(b.value)}</span>
                    </span>
                    <span className="mt-1.5 flex items-center gap-2.5">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                        <motion.span
                          className="block h-full origin-left rounded-full"
                          style={{ backgroundColor: ink(b.cat?.color) }}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: Math.max(0.012, b.value / items[0].value) }}
                          transition={{ duration: 0.6, delay: Math.min(0.3, i * 0.04), ease: [0.16, 1, 0.3, 1] }}
                        />
                      </span>
                      <span className="tnum w-9 text-right text-[13px] text-text-2">{pctText(b.pct)}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {items.length > TOP && (
            <button type="button" onClick={() => setAll(!all)} className="-mx-4 -mb-4 flex h-12 w-[calc(100%+2rem)] items-center justify-center gap-1.5 border-t border-border text-[14.5px] font-semibold text-gold">
              {all ? 'Show fewer' : `Show all ${items.length}`}
              <CaretDown size={14} weight="bold" className={`transition-transform duration-200 ${all ? 'rotate-180' : ''}`} aria-hidden />
            </button>
          )}
        </>
      )}
    </div>
  );
}

function FlowCard({ bars }: { bars: { label: string; title: string; in: number; out: number }[] }) {
  const fmt = useFmt();
  const [at, setAt] = useState<number | null>(null);
  // Right after the period changes, `at` can still point past the end of a shorter one.
  const bar = at !== null ? bars[at] : undefined;
  const shown = bar ?? { in: bars.reduce((a, b) => a + b.in, 0), out: bars.reduce((a, b) => a + b.out, 0) };
  return (
    <div className="card px-1.5 pb-1.5 pt-3.5">
      <div className="mb-2 px-2.5">
        <p className="tnum text-[13.5px] text-text-3">{bar ? bar.title : 'Whole period'}</p>
        <p className="mt-0.5 flex gap-x-5 text-[15px]">
          <Key color="var(--in)" label="In" value={fmt.num(shown.in)} />
          <Key color="var(--out)" label="Out" value={fmt.num(shown.out)} />
        </p>
      </div>
      <FlowBars data={bars} height={208} formatY={fmt.compact} onScrub={setAt} label={`Money in and out over ${bars.length} parts of the period. ${bars.map((b) => `${b.title}: in ${fmt.num(b.in)}, out ${fmt.num(b.out)}`).join('; ')}`} />
    </div>
  );
}

function Key({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="size-2.5 translate-y-px rounded-[3px]" style={{ backgroundColor: color }} aria-hidden />
      <span className="text-text-3">{label}</span>
      <span className="tnum font-semibold text-text">{value}</span>
    </span>
  );
}

function TrendCard({ points }: { points: { at: number; value: number }[] }) {
  const fmt = useFmt();
  const [at, setAt] = useState<number | null>(null);
  const point = points[at !== null && at < points.length ? at : points.length - 1];
  const values = useMemo(() => points.map((p) => p.value), [points]);
  const axis = useMemo(() => ({ formatY: fmt.compact, xLabels: points.map((p) => format(p.at, 'd MMM')) }), [points, fmt]);
  return (
    <div className="card px-1.5 pb-1.5 pt-3.5">
      <div className="mb-1 px-2.5">
        <p className="tnum text-[13.5px] text-text-3">{format(point.at, 'EEE, d MMM yyyy')}</p>
        <p className="tnum mt-0.5 text-[18px] font-semibold text-text">{fmt.money(point.value)}</p>
      </div>
      <TrendChart values={values} height={200} axis={axis} onScrub={setAt} label={`Balance from ${fmt.money(values[0])} to ${fmt.money(values[values.length - 1])}`} />
    </div>
  );
}

function ExportTile({ label, note, icon, onClick }: { label: string; note: string; icon: ReactNode; onClick: () => void }) {
  return (
    <motion.button type="button" whileTap={press} onClick={onClick} className="card flex flex-col items-start gap-2.5 p-3.5 text-left">
      {icon}
      <span>
        <span className="block text-[15px] font-semibold text-text">{label}</span>
        <span className="block text-[13px] text-text-3">{note}</span>
      </span>
    </motion.button>
  );
}

function DateInput({ label, value, onChange }: { label: string; value: number; onChange: (t: number) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium text-text-2">{label}</span>
      <input
        type="date"
        value={toInputDate(value)}
        onChange={(e) => {
          const t = fromInputDate(e.target.value);
          if (t !== null) onChange(t);
        }}
        className="h-12 w-full rounded-2xl bg-surface px-3.5 text-[16px] outline-none hairline focus:shadow-[inset_0_0_0_1.5px_var(--gold)]"
      />
    </label>
  );
}

/** The parts of a period shown as bars: a short label for the axis and a full one for reading a bar. */
function buildBuckets(p: Period, weekStartsOn: 0 | 1 | 6): { start: number; end: number; label: string; title: string }[] {
  if (p.kind === 'day') return [];
  const day = (i: number, label: string) => {
    const d = addDays(p.start, i);
    return { start: startOfDay(d).getTime(), end: endOfDay(d).getTime(), label: format(d, label), title: format(d, 'EEEE, d MMM') };
  };
  if (p.kind === 'week' || p.kind === 'last7') return Array.from({ length: 7 }, (_, i) => day(i, 'EEE'));
  if (p.kind === 'month') {
    return weeksOfMonth(p.start, weekStartsOn)
      .reverse()
      .map((w) => ({ ...w, label: `${format(w.start, 'd')}–${format(w.end, 'd')}`, title: `${format(w.start, 'd')} – ${format(w.end, 'd MMM')}` }));
  }
  const days = Math.round((p.end - p.start) / 86_400_000) + 1;
  if (days <= 31) return Array.from({ length: days }, (_, i) => day(i, 'd'));
  const out = [];
  let cur = new Date(new Date(p.start).getFullYear(), new Date(p.start).getMonth(), 1).getTime();
  while (cur <= p.end) {
    const next = new Date(new Date(cur).getFullYear(), new Date(cur).getMonth() + 1, 1).getTime();
    out.push({ start: Math.max(cur, p.start), end: Math.min(next - 1, p.end), label: format(cur, 'MMM'), title: format(cur, 'MMMM yyyy') });
    cur = next;
  }
  return out;
}
