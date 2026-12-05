import type { Account, Entry, EntryType } from '../db/types';

/**
 * Ledger engine — pure functions, no I/O.
 *
 * Balances are always DERIVED from entries (never stored), computed oldest → newest
 * in strict date-time order (ties broken by creation time, then id). Display code
 * shows the same rows newest-first.
 */

export interface LedgerRow {
  entry: Entry;
  /** Total of all accounts after this entry. */
  totalAfter: number;
  /** Balance of `entry.accountId` after this entry. */
  fromAfter: number;
  /** Transfers only: balance of `entry.toAccountId` after this entry. */
  toAfter?: number;
}

export interface Ledger {
  rows: LedgerRow[];
  byId: Map<string, LedgerRow>;
  openingTotal: number;
  openingByAccount: Map<string, number>;
  totalNow: number;
  byAccountNow: Map<string, number>;
}

/** `null` means "all accounts". */
export type AccountScope = string | null;

export function compareEntries(a: Entry, b: Entry): number {
  return a.date - b.date || a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function buildLedger(entries: Entry[], accounts: Account[]): Ledger {
  const active = entries.filter((e) => !e.deletedAt).sort(compareEntries);
  const openingByAccount = new Map<string, number>();
  for (const a of accounts) openingByAccount.set(a.id, a.openingBalance);
  const bal = new Map(openingByAccount);
  let total = accounts.reduce((s, a) => s + a.openingBalance, 0);
  const openingTotal = total;

  const rows: LedgerRow[] = [];
  const byId = new Map<string, LedgerRow>();
  for (const e of active) {
    const from = bal.get(e.accountId) ?? 0;
    let row: LedgerRow;
    if (e.type === 'in') {
      bal.set(e.accountId, from + e.amount);
      total += e.amount;
      row = { entry: e, totalAfter: total, fromAfter: from + e.amount };
    } else if (e.type === 'out') {
      bal.set(e.accountId, from - e.amount);
      total -= e.amount;
      row = { entry: e, totalAfter: total, fromAfter: from - e.amount };
    } else {
      const toId = e.toAccountId ?? '';
      const to = bal.get(toId) ?? 0;
      bal.set(e.accountId, from - e.amount);
      bal.set(toId, to + e.amount);
      row = { entry: e, totalAfter: total, fromAfter: from - e.amount, toAfter: to + e.amount };
    }
    rows.push(row);
    byId.set(e.id, row);
  }
  return { rows, byId, openingTotal, openingByAccount, totalNow: total, byAccountNow: bal };
}

export function touches(e: Entry, scope: AccountScope): boolean {
  return scope === null || e.accountId === scope || e.toAccountId === scope;
}

/** Signed effect of an entry on the balance in `scope`. */
export function deltaFor(e: Entry, scope: AccountScope): number {
  if (scope === null) return e.type === 'in' ? e.amount : e.type === 'out' ? -e.amount : 0;
  if (e.type === 'transfer') {
    if (e.accountId === scope && e.toAccountId === scope) return 0;
    if (e.accountId === scope) return -e.amount;
    if (e.toAccountId === scope) return e.amount;
    return 0;
  }
  if (e.accountId !== scope) return 0;
  return e.type === 'in' ? e.amount : -e.amount;
}

/** Balance in `scope` right after this row. */
export function balanceAfter(row: LedgerRow, scope: AccountScope): number {
  if (scope === null) return row.totalAfter;
  if (row.entry.accountId === scope) return row.fromAfter;
  if (row.entry.toAccountId === scope) return row.toAfter ?? 0;
  return 0;
}

function openingFor(ledger: Ledger, scope: AccountScope): number {
  return scope === null ? ledger.openingTotal : (ledger.openingByAccount.get(scope) ?? 0);
}

/** Index of the first row with date > ts (binary search). */
function upperBound(rows: LedgerRow[], ts: number): number {
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].entry.date <= ts) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Index of the first row with date >= ts. */
function lowerBound(rows: LedgerRow[], ts: number): number {
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].entry.date < ts) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Balance in `scope` at moment `ts` (entries at exactly `ts` are included). */
export function balanceAt(ledger: Ledger, ts: number, scope: AccountScope): number {
  let i = upperBound(ledger.rows, ts) - 1;
  while (i >= 0) {
    const row = ledger.rows[i];
    if (touches(row.entry, scope)) return balanceAfter(row, scope);
    i--;
  }
  return openingFor(ledger, scope);
}

export function balanceNow(ledger: Ledger, scope: AccountScope): number {
  return scope === null ? ledger.totalNow : (ledger.byAccountNow.get(scope) ?? 0);
}

/** Rows with start <= date <= end that touch `scope`, ascending. */
export function rowsInRange(ledger: Ledger, start: number, end: number, scope: AccountScope): LedgerRow[] {
  const i = lowerBound(ledger.rows, start);
  const j = upperBound(ledger.rows, end);
  const out: LedgerRow[] = [];
  for (let k = i; k < j; k++) if (touches(ledger.rows[k].entry, scope)) out.push(ledger.rows[k]);
  return out;
}

/* ------------------------------ day book ----------------------------- */

export interface DayGroup {
  key: string;
  dayStart: number;
  /** Newest first, for display. */
  rows: LedgerRow[];
  in: number;
  out: number;
  opening: number;
  closing: number;
}

export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function startOfDayTs(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Groups rows by day, newest day first and newest entry first inside each day.
 * Day In/Out include everything that moves the balance in `scope`, so
 * Closing = Opening + In − Out always holds.
 */
export function groupDays(ledger: Ledger, start: number, end: number, scope: AccountScope): DayGroup[] {
  const rows = rowsInRange(ledger, start, end, scope);
  const groups: DayGroup[] = [];
  let current: DayGroup | null = null;
  for (const row of rows) {
    const key = dayKey(row.entry.date);
    if (!current || current.key !== key) {
      current = { key, dayStart: startOfDayTs(row.entry.date), rows: [], in: 0, out: 0, opening: 0, closing: 0 };
      groups.push(current);
    }
    const d = deltaFor(row.entry, scope);
    if (d > 0) current.in += d;
    else current.out -= d;
    current.rows.push(row);
  }
  for (const g of groups) {
    g.closing = balanceAfter(g.rows[g.rows.length - 1], scope);
    g.opening = g.closing - g.in + g.out;
    g.rows.reverse();
  }
  return groups.reverse();
}

/* --------------------------- period summary -------------------------- */

export interface PeriodSummary {
  opening: number;
  closing: number;
  /** Real income (excludes transfers and adjustments). */
  in: number;
  /** Real spending (excludes transfers and adjustments). */
  out: number;
  net: number;
  adjustments: number;
  transfersIn: number;
  transfersOut: number;
  count: number;
  inByCategory: Map<string, number>;
  outByCategory: Map<string, number>;
}

export function summarize(ledger: Ledger, start: number, end: number, scope: AccountScope): PeriodSummary {
  const s: PeriodSummary = {
    opening: balanceAt(ledger, start - 1, scope),
    closing: balanceAt(ledger, end, scope),
    in: 0,
    out: 0,
    net: 0,
    adjustments: 0,
    transfersIn: 0,
    transfersOut: 0,
    count: 0,
    inByCategory: new Map(),
    outByCategory: new Map(),
  };
  for (const row of rowsInRange(ledger, start, end, scope)) {
    const e = row.entry;
    s.count++;
    if (e.type === 'transfer') {
      if (scope === null) continue;
      const d = deltaFor(e, scope);
      if (d > 0) s.transfersIn += d;
      else s.transfersOut -= d;
      continue;
    }
    if (e.adjustment) {
      s.adjustments += e.type === 'in' ? e.amount : -e.amount;
      continue;
    }
    const cat = e.categoryId ?? 'uncategorized';
    if (e.type === 'in') {
      s.in += e.amount;
      s.inByCategory.set(cat, (s.inByCategory.get(cat) ?? 0) + e.amount);
    } else {
      s.out += e.amount;
      s.outByCategory.set(cat, (s.outByCategory.get(cat) ?? 0) + e.amount);
    }
  }
  s.net = s.in - s.out;
  return s;
}

/* ----------------------------- suggestions --------------------------- */

export interface NoteSuggestion {
  note: string;
  type: EntryType;
  categoryId?: string;
  accountId: string;
  toAccountId?: string;
  count: number;
  last: number;
}

/** Builds an index of past notes → their most recent category/account. */
export function buildNoteIndex(entries: Entry[]): NoteSuggestion[] {
  const map = new Map<string, NoteSuggestion>();
  for (const e of entries) {
    if (e.deletedAt || e.adjustment) continue;
    const note = e.note.trim();
    if (!note) continue;
    const key = `${e.type}|${note.toLowerCase()}`;
    const cur = map.get(key);
    if (!cur) {
      map.set(key, { note, type: e.type, categoryId: e.categoryId, accountId: e.accountId, toAccountId: e.toAccountId, count: 1, last: e.date });
    } else {
      cur.count++;
      if (e.date > cur.last) {
        Object.assign(cur, { note, categoryId: e.categoryId, accountId: e.accountId, toAccountId: e.toAccountId, last: e.date });
      }
    }
  }
  return [...map.values()];
}

export function matchNotes(index: NoteSuggestion[], query: string, type: EntryType, limit = 6): NoteSuggestion[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return index
    .filter((s) => s.type === type && s.note.toLowerCase() !== q)
    .map((s) => {
      const n = s.note.toLowerCase();
      const rank = n.startsWith(q) ? 0 : n.split(/\s+/).some((w) => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : 9;
      return { s, rank };
    })
    .filter((x) => x.rank < 9)
    .sort((a, b) => a.rank - b.rank || b.s.count - a.s.count || b.s.last - a.s.last)
    .slice(0, limit)
    .map((x) => x.s);
}
