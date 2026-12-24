import { MagnifyingGlass, X } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { EmptyState } from '../components/ui/Controls';
import { Segmented } from '../components/ui/Segmented';
import { EntryRow } from '../components/ledger/EntryRow';
import { useUI } from '../state/ui';
import { useData } from '../state/data';
import { useFmt } from '../state/settings';
import { parseMinor } from '../lib/money';
import { endOfDay, format, fromInputDate, toInputDate } from '../lib/dates';
import type { EntryType } from '../db/types';

type TypeFilter = 'all' | EntryType;

export function SearchScreen() {
  const popScreen = useUI((s) => s.popScreen);
  const { ledger, categories, activeAccounts, categoryById, accountById } = useData();
  const fmt = useFmt();
  const [q, setQ] = useState('');
  const [type, setType] = useState<TypeFilter>('all');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);

  const results = useMemo(() => {
    const text = q.trim().toLowerCase();
    const amount = parseMinor(q);
    const active = text || type !== 'all' || accountId || categoryId || from || to;
    if (!active) return null;
    return ledger.rows
      .filter(({ entry: e }) => {
        if (type !== 'all' && e.type !== type) return false;
        if (accountId && e.accountId !== accountId && e.toAccountId !== accountId) return false;
        if (categoryId && e.categoryId !== categoryId) return false;
        if (from && e.date < from) return false;
        if (to && e.date > to) return false;
        if (text) {
          const cat = e.categoryId ? categoryById.get(e.categoryId)?.name.toLowerCase() ?? '' : '';
          const acc = accountById.get(e.accountId)?.name.toLowerCase() ?? '';
          const hit = e.note.toLowerCase().includes(text) || cat.includes(text) || acc.includes(text) || (amount !== null && amount > 0 && e.amount === amount);
          if (!hit) return false;
        }
        return true;
      })
      .slice()
      .reverse();
  }, [q, type, accountId, categoryId, from, to, ledger, categoryById, accountById]);

  const totals = useMemo(() => {
    if (!results) return null;
    let i = 0;
    let o = 0;
    for (const r of results) {
      if (r.entry.adjustment) continue;
      if (r.entry.type === 'in') i += r.entry.amount;
      else if (r.entry.type === 'out') o += r.entry.amount;
    }
    return { i, o };
  }, [results]);

  const scope = accountId || null;
  const selectCls = 'h-12 min-w-0 flex-1 rounded-2xl bg-surface-2 px-3 text-[14.5px] text-text outline-none hairline focus:shadow-[inset_0_0_0_1.5px_var(--gold)]';

  return (
    <div className="pb-16">
      <ScreenHeader title="Search" onBack={popScreen} />
      <div className="space-y-3 px-5">
        <label className="flex h-12 items-center gap-2 rounded-2xl bg-surface-2 px-3.5 hairline focus-within:shadow-[inset_0_0_0_1.5px_var(--gold)]">
          <MagnifyingGlass size={20} className="text-text-3" aria-hidden />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Note, category or exact amount" aria-label="Search" className="h-full flex-1 bg-transparent text-[16px] outline-none placeholder:text-text-3" />
          {q && (
            <button type="button" aria-label="Clear search" onClick={() => setQ('')} className="grid size-8 place-items-center rounded-full text-text-3 hover:text-text">
              <X size={16} weight="bold" />
            </button>
          )}
        </label>
        <Segmented<TypeFilter>
          label="Type"
          size="sm"
          value={type}
          onChange={setType}
          options={[
            { value: 'all', label: 'All' },
            { value: 'in', label: 'In', tone: 'in' },
            { value: 'out', label: 'Out', tone: 'out' },
            { value: 'transfer', label: 'Transfer', tone: 'transfer' },
          ]}
        />
        <div className="flex gap-2">
          <select aria-label="Account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={selectCls}>
            <option value="">All accounts</option>
            {activeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select aria-label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={selectCls}>
            <option value="">All categories</option>
            {categories
              .filter((c) => !c.archived && (type === 'all' || type === c.type))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.type === 'in' ? '↓ ' : '↑ '}
                  {c.name}
                </option>
              ))}
          </select>
        </div>
        <div className="flex gap-2">
          <input type="date" aria-label="From date" value={from ? toInputDate(from) : ''} onChange={(e) => setFrom(fromInputDate(e.target.value))} className={selectCls} />
          <input type="date" aria-label="To date" value={to ? toInputDate(to) : ''} onChange={(e) => setTo(e.target.value ? endOfDay(fromInputDate(e.target.value)!).getTime() : null)} className={selectCls} />
        </div>

        {results === null ? (
          <EmptyState icon={<MagnifyingGlass size={30} weight="duotone" />} title="Find any entry" body="Search by note, category, account or an exact amount, or use the filters." />
        ) : results.length === 0 ? (
          <EmptyState icon={<MagnifyingGlass size={30} weight="duotone" />} title="No matches" body="Try a different word or remove a filter." />
        ) : (
          <>
            <p className="px-1 text-[13px] text-text-3" role="status">
              {results.length} result{results.length === 1 ? '' : 's'} · <span className="text-in">{fmt.plus(totals!.i)}</span> · <span className="text-out">{fmt.minus(totals!.o)}</span>
            </p>
            <div className="divide-y divide-[var(--border)] card overflow-hidden">
              {results.slice(0, 300).map((r) => (
                <EntryRow key={r.entry.id} row={r} scope={scope} showDate={format(r.entry.date, 'd MMM yy')} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
