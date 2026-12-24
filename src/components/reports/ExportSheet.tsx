import { motion } from 'motion/react';
import { Check, FileCsv, FilePdf, FileXls, Lock } from '@phosphor-icons/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { Switch } from '../ui/Controls';
import { ChipGroup } from '../settings/SettingsBlocks';
import { useData } from '../../state/data';
import { useSettings, useSetting } from '../../state/settings';
import { toast } from '../../state/toast';
import { feedback } from '../../lib/feedback';
import { press } from '../../lib/motion';
import { format, isSameDay, periodTitle, type Period } from '../../lib/dates';
import { savedMessage } from '../../native/platform';
import type { AccountScope } from '../../lib/ledger';
import type { ReportOptions } from '../../db/types';
import {
  amountTone,
  buildExportRows,
  cellText,
  COLUMN_LABEL,
  exportCSV,
  exportExcel,
  exportPDF,
  reportColumns,
  withReportDefaults,
  type ColumnKey,
  type ExportSpec,
} from '../../backup/exporters';

export type ExportFormat = 'pdf' | 'xlsx' | 'csv';

const FORMATS: { value: ExportFormat; label: string; sub: string; icon: ReactNode }[] = [
  { value: 'pdf', label: 'PDF', sub: 'Print & share', icon: <FilePdf size={24} weight="duotone" className="text-out" /> },
  { value: 'xlsx', label: 'Excel', sub: 'Edit & filter', icon: <FileXls size={24} weight="duotone" className="text-in" /> },
  { value: 'csv', label: 'CSV', sub: 'Plain data', icon: <FileCsv size={24} weight="duotone" className="text-gold" /> },
];

/** Shrinks a wide child to the container's width, like a page thumbnail, so every column shows. */
function FitWidth({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });
  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const scale = Math.min(1, o.clientWidth / Math.max(1, i.scrollWidth));
      setFit({ scale, height: i.offsetHeight * scale });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={outer} className="overflow-hidden" style={{ height: fit.height || undefined }}>
      <div ref={inner} className="w-max min-w-full origin-top-left" style={{ transform: `scale(${fit.scale})` }}>
        {children}
      </div>
    </div>
  );
}

// Paper colours, the same as the PDF, whatever the app theme.
const PAPER_TONE = { in: '#0b7a4b', out: '#c2352f', transfer: '#2f5bd3' } as const;
const NUMERIC: ColumnKey[] = ['in', 'out', 'amount', 'balance'];
const TEXT_COLS: ColumnKey[] = ['note', 'category', 'account'];

function Label({ children }: { children: ReactNode }) {
  return <p className="mb-2.5 mt-6 font-serif text-[18px] font-semibold text-text">{children}</p>;
}

/** A column toggle; Date, Note and Balance are always on. */
function ColumnChip({ on, locked, onClick, children }: { on: boolean; locked?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-disabled={locked || undefined}
      whileTap={locked ? undefined : press}
      onClick={locked ? undefined : onClick}
      className={`hit relative inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold transition-colors ${
        locked ? 'bg-surface-2 text-text-3 hairline' : on ? 'bg-gold-soft text-text shadow-[inset_0_0_0_1.5px_var(--gold)]' : 'bg-surface-2 text-text-2 hairline'
      }`}
    >
      {locked ? (
        <Lock size={13} weight="bold" aria-hidden />
      ) : on ? (
        <Check size={14} weight="bold" className="text-gold" aria-hidden />
      ) : (
        <span className="size-3.5 rounded-full border-[1.5px] border-[var(--border-strong)]" aria-hidden />
      )}
      {children}
    </motion.button>
  );
}

function LayoutCard({ selected, onSelect, title, children }: { selected: boolean; onSelect: () => void; title: string; children: ReactNode }) {
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={selected}
      whileTap={press}
      onClick={onSelect}
      className={`rounded-[18px] p-3 text-left transition-colors ${selected ? 'bg-gold-soft shadow-[inset_0_0_0_2px_var(--gold)]' : 'bg-surface-2 hairline'}`}
    >
      <span className="block rounded-lg bg-white px-2 py-1.5 text-[10.5px] font-semibold leading-[1.55] text-[#18161a]" aria-hidden>
        {children}
      </span>
      <span className="mt-2 flex items-center justify-between gap-2">
        <span className={`text-[13.5px] font-semibold ${selected ? 'text-text' : 'text-text-2'}`}>{title}</span>
        <span className={`grid size-[18px] shrink-0 place-items-center rounded-full border-2 ${selected ? 'border-gold' : 'border-[var(--border-strong)]'}`} aria-hidden>
          {selected && <span className="size-2 rounded-full bg-gold" />}
        </span>
      </span>
    </motion.button>
  );
}

/** Choose format and layout for an exported report, see a live preview, then save or share it. */
export function ExportSheet({ open, onClose, period, scope, initialFormat }: { open: boolean; onClose: () => void; period: Period; scope: AccountScope; initialFormat: ExportFormat }) {
  const data = useData();
  const currency = useSetting('currency');
  const stored = useSetting('reportOptions');
  const set = useSettings((s) => s.set);
  const o = useMemo(() => withReportDefaults(stored), [stored]);
  const [kind, setKind] = useState<ExportFormat>(initialFormat);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setKind(initialFormat);
  }, [open, initialFormat]);

  const update = (patch: Partial<ReportOptions>) => {
    feedback('toggle');
    set('reportOptions', { ...o, ...patch });
  };

  const accountName = scope ? data.accountById.get(scope)?.name ?? 'Account' : 'All accounts';
  const spec = useMemo<ExportSpec>(
    () => ({
      start: period.start,
      end: period.end,
      scope,
      currency,
      options: o,
      title: `${periodTitle(period)} · ${accountName}`,
    }),
    [period, scope, currency, o, accountName],
  );
  const rows = useMemo(() => (open ? buildExportRows(data, spec) : []), [open, data, spec]);
  const cols = reportColumns(o, kind !== 'pdf');

  const run = async () => {
    setBusy(true);
    try {
      // A new name every time, so the app it's shared to can never show an older copy of the report.
      const range = `${format(period.start, 'yyyy-MM-dd')}${isSameDay(period.start, period.end) ? '' : `_to_${format(period.end, 'yyyy-MM-dd')}`}`;
      const file: ExportSpec = { ...spec, fileName: `InOutly_${range}_${format(Date.now(), 'HHmmss')}` };
      const how = kind === 'pdf' ? await exportPDF(data, file) : kind === 'xlsx' ? await exportExcel(data, file) : await exportCSV(data, file);
      feedback('success');
      toast({ message: savedMessage(`${kind === 'xlsx' ? 'Excel' : kind.toUpperCase()} report`, how), tone: 'success' });
      onClose();
    } catch (e) {
      feedback('error');
      toast({ message: (e as Error).message || 'Export failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const label = FORMATS.find((f) => f.value === kind)!.label;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Export report"
      size="full"
      footer={
        <Button variant="gold" size="lg" block disabled={busy || rows.length === 0} onClick={() => void run()}>
          {busy ? 'Preparing…' : rows.length === 0 ? 'Nothing to export' : `Export ${label} · ${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}`}
        </Button>
      }
    >
      <p className="-mt-1 text-[13px] text-text-3">
        {periodTitle(period)} · {accountName}
      </p>

      <Label>Format</Label>
      <div role="radiogroup" aria-label="Format" className="grid grid-cols-3 gap-2">
        {FORMATS.map((f) => {
          const on = f.value === kind;
          return (
            <motion.button
              key={f.value}
              type="button"
              role="radio"
              aria-checked={on}
              whileTap={press}
              onClick={() => {
                feedback('toggle');
                setKind(f.value);
              }}
              className={`flex flex-col items-start gap-2 rounded-[18px] p-3 text-left transition-colors ${on ? 'bg-gold-soft shadow-[inset_0_0_0_2px_var(--gold)]' : 'bg-surface-2 hairline'}`}
            >
              {f.icon}
              <span>
                <span className="block text-[14.5px] font-semibold text-text">{f.label}</span>
                <span className={`block text-[13px] ${on ? 'text-text-2' : 'text-text-3'}`}>{f.sub}</span>
              </span>
            </motion.button>
          );
        })}
      </div>

      <Label>Preview</Label>
      <div className="overflow-hidden rounded-2xl bg-white p-2 shadow-[0_10px_30px_-18px_rgba(0,0,0,0.6)]">
        <FitWidth>
          <table className="w-full border-collapse text-[10px] leading-tight text-[#18161a]">
            <thead>
              <tr className="bg-[#181612] text-[#f3dca0]">
                {cols.map((c) => (
                  <th key={c} className={`whitespace-nowrap px-1.5 py-1.5 font-semibold ${NUMERIC.includes(c) ? 'text-right' : 'text-left'}`}>
                    {COLUMN_LABEL[c]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 4).map((r, i) => (
                <tr key={i} className={i % 2 ? 'bg-[#f8f5ee]' : ''}>
                  {cols.map((c) => {
                    const tone = amountTone(r, c);
                    return (
                      <td
                        key={c}
                        className={`whitespace-nowrap px-1.5 py-1 ${NUMERIC.includes(c) ? 'text-right' : ''} ${c === 'balance' ? 'font-bold' : ''} ${TEXT_COLS.includes(c) ? 'max-w-[96px] truncate' : ''}`}
                        style={tone ? { color: PAPER_TONE[tone] } : undefined}
                      >
                        {cellText(r, c)}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={cols.length} className="px-2 py-3 text-center text-[#6f6a60]">
                    No entries in this period
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </FitWidth>
        {rows.length > 4 && <p className="px-1.5 pt-1.5 text-[10px] text-[#6f6a60]">+ {rows.length - 4} more</p>}
      </div>

      <Label>Columns</Label>
      <div className="flex flex-wrap gap-2">
        <ColumnChip on locked>
          Date
        </ColumnChip>
        <ColumnChip on locked>
          Note
        </ColumnChip>
        <ColumnChip on={o.time} onClick={() => update({ time: !o.time })}>
          Time
        </ColumnChip>
        <ColumnChip on={o.category} onClick={() => update({ category: !o.category })}>
          Category
        </ColumnChip>
        <ColumnChip on={o.account} onClick={() => update({ account: !o.account })}>
          Account
        </ColumnChip>
        <ColumnChip on locked>
          Balance
        </ColumnChip>
      </div>

      <Label>Money in & out</Label>
      <div role="radiogroup" aria-label="Money in and out" className="grid grid-cols-2 gap-2.5">
        <LayoutCard selected={o.amounts === 'separate'} onSelect={() => update({ amounts: 'separate' })} title="Two columns">
          <span className="grid grid-cols-2 gap-x-2 text-right">
            <span className="text-[#6f6a60]">In</span>
            <span className="text-[#6f6a60]">Out</span>
            <span className="text-[#0b7a4b]">8,000</span>
            <span />
            <span />
            <span className="text-[#c2352f]">1,250</span>
          </span>
        </LayoutCard>
        <LayoutCard selected={o.amounts === 'combined'} onSelect={() => update({ amounts: 'combined' })} title="One column">
          <span className="grid text-right">
            <span className="text-[#6f6a60]">Amount</span>
            <span className="text-[#0b7a4b]">+8,000</span>
            <span className="text-[#c2352f]">−1,250</span>
          </span>
        </LayoutCard>
      </div>

      <div className="mt-6 space-y-5">
        <ChipGroup
          label="Order"
          value={o.order}
          onChange={(v) => update({ order: v })}
          options={[
            { value: 'newest', label: 'Newest first' },
            { value: 'oldest', label: 'Oldest first', sub: 'Like a bank statement' },
          ]}
        />
        <ChipGroup
          label="Include"
          value={o.show}
          onChange={(v) => update({ show: v })}
          options={[
            { value: 'all', label: 'Everything' },
            { value: 'in', label: 'Money in' },
            { value: 'out', label: 'Money out' },
          ]}
        />
      </div>

      {kind !== 'csv' && (
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 hairline">
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-semibold text-text">Totals by category</span>
            <span className="block text-[13px] text-text-3">{kind === 'pdf' ? 'A table at the end of the PDF' : 'An extra sheet in the Excel file'}</span>
          </span>
          <Switch checked={o.categoryTotals} onChange={(v) => set('reportOptions', { ...o, categoryTotals: v })} label="Totals by category" />
        </div>
      )}
      <p className="mt-4 pb-2 text-center text-[13px] text-text-3">Your choices are remembered for next time.</p>
    </Sheet>
  );
}
