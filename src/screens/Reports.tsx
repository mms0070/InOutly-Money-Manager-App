import { AnimatePresence, motion } from 'motion/react';
import { CaretLeft, CaretRight, ChartDonut, FileCsv, FilePdf, FileXls, TrendDown, TrendUp } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { TopBar } from '../components/layout/TopBar';
import { IconButton, Button } from '../components/ui/Button';
import { Segmented } from '../components/ui/Segmented';
import { SectionTitle, EmptyState } from '../components/ui/Controls';
import { TintIcon } from '../components/ui/Money';
import { Sheet } from '../components/ui/Sheet';
import { ScopeChips } from '../components/ledger/ScopeChips';
import { EntryRow } from '../components/ledger/EntryRow';
import { useData } from '../state/data';
import { useFmt, useSetting } from '../state/settings';
import { useUI } from '../state/ui';
import { balanceAt, rowsInRange, summarize, type PeriodSummary } from '../lib/ledger';
import { pctChange } from '../lib/money';
import { addDays, format, fromInputDate, periodFor, periodLabel, shiftPeriod, startOfDay, toInputDate, weeksOfMonth, endOfDay, type Period, type PeriodKind } from '../lib/dates';
import { exportCSV, exportExcel, exportPDF } from '../backup/exporters';
import { toast } from '../state/toast';
import { feedback } from '../lib/feedback';
import { savedMessage } from '../native/platform';

type Kind = Exclude<PeriodKind, 'year'>;

export function ReportsScreen() {
  const data = useData();
  const { ledger, categoryById } = data;
  const fmt = useFmt();
  const scope = useUI((s) => s.scope);
  const weekStartsOn = useSetting('weekStartsOn');
  const currency = useSetting('currency');
  const [period, setPeriod] = useState<Period>(() => periodFor('month', Date.now(), weekStartsOn));
  const [side, setSide] = useState<'out' | 'in'>('out');
  const [openCat, setOpenCat] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const setKind = (k: Kind) => {
    if (k === 'custom') {
      const end = endOfDay(Date.now()).getTime();
      setPeriod({ kind: 'custom', start: startOfDay(addDays(Date.now(), -29)).getTime(), end });
    } else setPeriod(periodFor(k, Date.now(), weekStartsOn));
  };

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
    return { label: b.label, In: x.in / 100, Out: x.out / 100 };
  }), [ledger, period, scope, weekStartsOn]);

  const trend = useMemo(() => {
    if (period.kind === 'day') return [];
    const days = Math.min(Math.round((period.end - period.start) / 86_400_000) + 1, 370);
    const step = days > 62 ? 7 : 1;
    const out = [];
    for (let i = 0; i < days; i += step) {
      const d = endOfDay(addDays(period.start, i)).getTime();
      if (d > Date.now() + 86_400_000) break;
      out.push({ label: format(d, 'd MMM'), v: balanceAt(ledger, Math.min(d, period.end), scope) / 100 });
    }
    return out;
  }, [ledger, period, scope]);

  const doExport = async (kind: 'pdf' | 'xlsx' | 'csv') => {
    setBusy(kind);
    try {
      const spec = { start: period.start, end: period.end, scope, currency, title: `${periodLabel(period)} · ${scope ? data.accountById.get(scope)?.name : 'All accounts'}` };
      const how = kind === 'pdf' ? await exportPDF(data, spec) : kind === 'xlsx' ? await exportExcel(data, spec) : await exportCSV(data, spec);
      feedback('success');
      toast({ message: savedMessage(`${kind === 'xlsx' ? 'Excel' : kind.toUpperCase()} report`, how), tone: 'success' });
    } catch (e) {
      feedback('error');
      toast({ message: (e as Error).message || 'Export failed', tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const catRows = useMemo(
    () => (openCat ? rowsInRange(ledger, period.start, period.end, scope).filter((r) => r.entry.categoryId === openCat && !r.entry.adjustment).reverse() : []),
    [openCat, ledger, period, scope],
  );

  const chartTooltip = {
    contentStyle: { background: 'var(--surface-3)', border: '1px solid var(--border-strong)', borderRadius: 12, fontSize: 12, color: 'var(--text)' },
    labelStyle: { color: 'var(--text-2)' },
    formatter: (v: unknown) => fmt.money(Math.round(Number(v ?? 0) * 100)),
  };

  return (
    <div className="pb-32">
      <TopBar title="Reports" eyebrow="Insights" />
      <div className="space-y-3 px-5">
        <Segmented<Kind>
          label="Report period"
          value={period.kind as Kind}
          onChange={setKind}
          size="sm"
          options={[
            { value: 'day', label: 'Daily' },
            { value: 'week', label: 'Weekly' },
            { value: 'month', label: 'Monthly' },
            { value: 'custom', label: 'Custom' },
          ]}
        />
        <ScopeChips />
        {period.kind === 'custom' ? (
          <div className="grid grid-cols-2 gap-2">
            <DateInput label="From" value={period.start} onChange={(t) => setPeriod({ ...period, start: t })} />
            <DateInput label="To" value={period.end} onChange={(t) => setPeriod({ ...period, end: endOfDay(t).getTime() })} />
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <IconButton label="Previous period" onClick={() => setPeriod(shiftPeriod(period, -1, weekStartsOn))}>
              <CaretLeft size={20} weight="bold" />
            </IconButton>
            <p className="font-serif text-[18px] font-semibold text-text">{periodLabel(period)}</p>
            <IconButton label="Next period" disabled={period.end >= Date.now()} className="disabled:opacity-30" onClick={() => setPeriod(shiftPeriod(period, 1, weekStartsOn))}>
              <CaretRight size={20} weight="bold" />
            </IconButton>
          </div>
        )}

        <PeriodCard s={s} prev={prev} scoped={scope !== null} />

        {/* Category breakdown */}
        <SectionTitle>Where the money {side === 'out' ? 'went' : 'came from'}</SectionTitle>
        <div className="rounded-[var(--radius-card)] bg-surface p-4 hairline">
          <Segmented
            label="Breakdown side"
            size="sm"
            value={side}
            onChange={setSide}
            options={[
              { value: 'out', label: 'Money out', tone: 'out' },
              { value: 'in', label: 'Money in', tone: 'in' },
            ]}
          />
          {breakdown.length === 0 ? (
            <EmptyState icon={<ChartDonut size={30} weight="duotone" />} title="Nothing to show" body={`No money ${side} in this period.`} />
          ) : (
            <>
              <div className="relative mx-auto mt-3 h-[210px] w-full max-w-[260px]" role="img" aria-label={`Breakdown: ${breakdown.slice(0, 3).map((b) => `${b.cat?.name ?? 'Other'} ${b.pct.toFixed(0)}%`).join(', ')}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={breakdown} dataKey="value" nameKey="id" innerRadius="66%" outerRadius="96%" paddingAngle={breakdown.length > 1 ? 2 : 0} stroke="none" animationDuration={700}>
                      {breakdown.map((b) => (
                        <Cell key={b.id} fill={b.cat?.color ?? '#9A9488'} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-3">Total {side}</p>
                    <p className={`tnum text-[19px] font-semibold ${side === 'out' ? 'text-out' : 'text-in'}`}>{fmt.compact(side === 'out' ? s.out : s.in)}</p>
                  </div>
                </div>
              </div>
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {breakdown.map((b, i) => (
                  <motion.li key={b.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.03 } }}>
                    <button type="button" onClick={() => setOpenCat(b.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
                      <span className="tnum w-[46px] shrink-0 rounded-lg py-1 text-center text-[12px] font-bold text-[#141210]" style={{ backgroundColor: b.cat?.color ?? '#9A9488' }}>
                        {b.pct < 1 ? '<1' : b.pct.toFixed(0)}%
                      </span>
                      <TintIcon icon={b.cat?.icon ?? 'other'} color={b.cat?.color ?? '#9A9488'} size={32} />
                      <span className="flex-1 truncate text-[14.5px] font-medium text-text">{b.cat?.name ?? 'Uncategorised'}</span>
                      <span className="tnum text-[14px] font-semibold text-text">{fmt.money(b.value)}</span>
                      <CaretRight size={14} className="text-text-3" aria-hidden />
                    </button>
                  </motion.li>
                ))}
              </ul>
            </>
          )}
        </div>

        {/* In vs Out */}
        {bars.length > 1 && (
          <>
            <SectionTitle>In vs Out</SectionTitle>
            <div className="h-[220px] rounded-[var(--radius-card)] bg-surface px-1 pb-1 pt-4 hairline">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bars} margin={{ left: 0, right: 8 }} barGap={2}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} width={44} tickFormatter={(v: number) => fmt.compact(v * 100)} />
                  <Tooltip cursor={{ fill: 'var(--surface-2)' }} {...chartTooltip} />
                  <Bar dataKey="In" fill="var(--in)" radius={[6, 6, 0, 0]} maxBarSize={18} />
                  <Bar dataKey="Out" fill="var(--out)" radius={[6, 6, 0, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}

        {/* Balance trend */}
        {trend.length > 1 && (
          <>
            <SectionTitle>Balance trend</SectionTitle>
            <div className="h-[200px] rounded-[var(--radius-card)] bg-surface px-1 pb-1 pt-4 hairline">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ left: 0, right: 12 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} width={44} domain={['auto', 'auto']} tickFormatter={(v: number) => fmt.compact(v * 100)} />
                  <Tooltip {...chartTooltip} />
                  <Line type="monotone" dataKey="v" name="Balance" stroke="var(--gold)" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        )}

        {/* Export */}
        <SectionTitle>Export this report</SectionTitle>
        <div className="grid grid-cols-3 gap-2">
          <Button variant="solid" onClick={() => void doExport('pdf')} disabled={!!busy} icon={<FilePdf size={20} weight="duotone" className="text-out" />}>
            {busy === 'pdf' ? '…' : 'PDF'}
          </Button>
          <Button variant="solid" onClick={() => void doExport('xlsx')} disabled={!!busy} icon={<FileXls size={20} weight="duotone" className="text-in" />}>
            {busy === 'xlsx' ? '…' : 'Excel'}
          </Button>
          <Button variant="solid" onClick={() => void doExport('csv')} disabled={!!busy} icon={<FileCsv size={20} weight="duotone" className="text-gold" />}>
            {busy === 'csv' ? '…' : 'CSV'}
          </Button>
        </div>
      </div>

      <Sheet open={!!openCat} onClose={() => setOpenCat(null)} title={openCat ? categoryById.get(openCat)?.name ?? 'Category' : ''}>
        <p className="mb-2 text-[13px] text-text-3">{periodLabel(period)} · {catRows.length} entries</p>
        <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-surface hairline">
          {catRows.map((r) => (
            <EntryRow key={r.entry.id} row={r} scope={scope} showDate={format(r.entry.date, 'd MMM')} />
          ))}
        </div>
      </Sheet>
    </div>
  );
}

function PeriodCard({ s, prev, scoped }: { s: PeriodSummary; prev: PeriodSummary; scoped: boolean }) {
  const fmt = useFmt();
  const inChange = pctChange(s.in, prev.in);
  const outChange = pctChange(s.out, prev.out);
  return (
    <AnimatePresence mode="wait">
      <motion.div key={`${s.opening}-${s.closing}-${s.in}-${s.out}`} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} className="overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
        <div className="grid grid-cols-2 gap-px bg-[var(--border)]">
          <Fig label="Opening" value={fmt.money(s.opening)} />
          <Fig label="Closing" value={fmt.money(s.closing)} strong />
          <Fig label="Total in" value={fmt.money(s.in)} tone="in" change={inChange} goodWhenUp />
          <Fig label="Total out" value={fmt.money(s.out)} tone="out" change={outChange} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border px-4 py-2.5 text-[12.5px] text-text-3">
          <span>
            Net <span className={`tnum font-semibold ${s.net >= 0 ? 'text-in' : 'text-out'}`}>{fmt.money(s.net, 'always')}</span>
          </span>
          {s.adjustments !== 0 && <span>Adjustments {fmt.money(s.adjustments, 'always')}</span>}
          {scoped && (s.transfersIn > 0 || s.transfersOut > 0) && (
            <span>
              Transfers +{fmt.num(s.transfersIn)} / −{fmt.num(s.transfersOut)}
            </span>
          )}
          <span>{s.count} entries</span>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

function Fig({ label, value, tone, strong, change, goodWhenUp }: { label: string; value: string; tone?: 'in' | 'out'; strong?: boolean; change?: number | null; goodWhenUp?: boolean }) {
  const up = (change ?? 0) > 0;
  const good = goodWhenUp ? up : !up;
  return (
    <div className={`bg-surface px-4 py-3 ${strong ? 'bg-gold-soft' : ''}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-3">{label}</p>
      <p className={`tnum mt-0.5 truncate text-[16px] font-semibold ${tone === 'in' ? 'text-in' : tone === 'out' ? 'text-out' : 'text-text'}`}>{value}</p>
      {change !== undefined && change !== null && Math.abs(change) >= 0.5 && (
        <p className={`mt-0.5 flex items-center gap-1 text-[11.5px] font-medium ${good ? 'text-in' : 'text-out'}`}>
          {up ? <TrendUp size={13} weight="bold" aria-hidden /> : <TrendDown size={13} weight="bold" aria-hidden />}
          {Math.abs(change).toFixed(0)}% vs last period
        </p>
      )}
    </div>
  );
}

function DateInput({ label, value, onChange }: { label: string; value: number; onChange: (t: number) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-medium text-text-3">{label}</span>
      <input
        type="date"
        value={toInputDate(value)}
        onChange={(e) => {
          const t = fromInputDate(e.target.value);
          if (t !== null) onChange(t);
        }}
        className="h-11 w-full rounded-xl bg-surface-2 px-3 text-[15px] outline-none hairline focus:shadow-[inset_0_0_0_1.5px_var(--gold)]"
      />
    </label>
  );
}

function buildBuckets(p: Period, weekStartsOn: 0 | 1 | 6): { start: number; end: number; label: string }[] {
  if (p.kind === 'day') return [];
  if (p.kind === 'week') {
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(p.start, i);
      return { start: startOfDay(d).getTime(), end: endOfDay(d).getTime(), label: format(d, 'EEE') };
    });
  }
  if (p.kind === 'month') {
    return weeksOfMonth(p.start, weekStartsOn)
      .reverse()
      .map((w) => ({ ...w, label: `${format(w.start, 'd')}–${format(w.end, 'd')}` }));
  }
  const days = Math.round((p.end - p.start) / 86_400_000) + 1;
  if (days <= 31) {
    return Array.from({ length: days }, (_, i) => {
      const d = addDays(p.start, i);
      return { start: startOfDay(d).getTime(), end: endOfDay(d).getTime(), label: format(d, 'd') };
    });
  }
  const out = [];
  let cur = new Date(new Date(p.start).getFullYear(), new Date(p.start).getMonth(), 1).getTime();
  while (cur <= p.end) {
    const next = new Date(new Date(cur).getFullYear(), new Date(cur).getMonth() + 1, 1).getTime();
    out.push({ start: Math.max(cur, p.start), end: Math.min(next - 1, p.end), label: format(cur, 'MMM') });
    cur = next;
  }
  return out;
}
