import type { Account, Category, Entry, EntryType } from '../db/types';
import { parseMinor } from '../lib/money';
import { guessIcon, PALETTE } from '../lib/icons';
import { readHtmlTable } from './htmlTable';

/* ------------------------------------------------------------------ */
/*  1. Parse                                                           */
/* ------------------------------------------------------------------ */

export interface MMRow {
  /** Position in the original file (file is newest first). */
  index: number;
  date: number;
  account: string;
  category: string;
  emoji: string;
  subcategory: string;
  note: string;
  description: string;
  amount: number;
  kind: EntryType | 'transfer-in' | 'unknown';
  kindRaw: string;
}

const LEADING_EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|‍|️|\s)+/u;

export function splitEmoji(raw: string): { emoji: string; name: string } {
  const m = raw.match(LEADING_EMOJI);
  if (!m) return { emoji: '', name: raw.trim() };
  return { emoji: m[0].trim(), name: raw.slice(m[0].length).trim() };
}

export function parseMMDate(v: unknown): number | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.getTime();
  if (typeof v === 'number' && Number.isFinite(v)) {
    // Excel serial date (days since 1899-12-30), interpreted as local time.
    const ms = Math.round((v - 25569) * 86400 * 1000);
    const d = new Date(ms);
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()).getTime();
  }
  const s = String(v ?? '').trim();
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const [, dd, mm, yyyy, hh = '0', mi = '0', ss = '0'] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh), Number(mi), Number(ss));
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

function kindOf(raw: string): MMRow['kind'] {
  const k = raw.toLowerCase();
  if (k.includes('income')) return 'in';
  if (k.includes('expense')) return 'out';
  if (k.includes('transfer')) return k.includes('in') && !k.includes('out') ? 'transfer-in' : 'transfer';
  return 'unknown';
}

/** Converts a 2-D table (header row first) into Money Manager rows. */
export function rowsFromTable(table: unknown[][]): MMRow[] {
  const headerIdx = table.findIndex((r) => r.some((c) => String(c).trim().toLowerCase() === 'date'));
  if (headerIdx < 0) throw new Error('This file does not look like a Money Manager export (no "Date" column).');
  const header = table[headerIdx].map((c) => String(c).trim());
  const find = (name: string) => header.findIndex((h) => h.toLowerCase() === name.toLowerCase());
  const iDate = find('Date');
  const iAccount = find('Account');
  const iCategory = find('Category');
  const iSub = find('Subcategory');
  const iNote = find('Note');
  const iKind = header.findIndex((h) => /income\s*\/\s*expense/i.test(h));
  const iDesc = find('Description');
  // Prefer the base-currency column (its header is a currency code such as "PKR"); fall back to "Amount".
  const iBase = header.findIndex((h) => /^[A-Z]{3}$/.test(h));
  const iAmount = iBase >= 0 ? iBase : find('Amount');
  if (iDate < 0 || iKind < 0 || iAmount < 0) {
    throw new Error('Missing required columns (Date, Income/Expense, Amount).');
  }

  const out: MMRow[] = [];
  table.slice(headerIdx + 1).forEach((r, index) => {
    const date = parseMMDate(r[iDate]);
    const amount = parseMinor(String(r[iAmount] ?? ''));
    if (date === null || amount === null) return;
    const { emoji, name } = splitEmoji(String(r[iCategory] ?? ''));
    const kindRaw = String(r[iKind] ?? '');
    out.push({
      index,
      date,
      account: String(r[iAccount] ?? '').trim() || 'Accounts',
      category: name || 'Other',
      emoji,
      subcategory: iSub >= 0 ? String(r[iSub] ?? '').trim() : '',
      note: iNote >= 0 ? String(r[iNote] ?? '').trim() : '',
      description: iDesc >= 0 ? String(r[iDesc] ?? '').trim() : '',
      amount: Math.abs(amount),
      kind: kindOf(kindRaw),
      kindRaw,
    });
  });
  return out;
}

export async function parseMoneyManagerFile(file: Blob): Promise<MMRow[]> {
  const buf = await file.arrayBuffer();
  const head = new TextDecoder('utf-8').decode(buf.slice(0, 512)).trimStart().toLowerCase();
  if (head.startsWith('<')) {
    return rowsFromTable(readHtmlTable(new TextDecoder('utf-8').decode(buf)));
  }
  const XLSX = await import('xlsx');
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const table = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '' });
  return rowsFromTable(table);
}

/* ------------------------------------------------------------------ */
/*  2. Plan (preview)                                                  */
/* ------------------------------------------------------------------ */

export type RowRole = 'entry' | 'opening' | 'carry' | 'duplicate' | 'transfer-pair' | 'unknown';

export interface PlannedRow extends MMRow {
  role: RowRole;
  /** Default decision; the user can flip carry-forward rows in the preview. */
  skip: boolean;
  reason?: string;
  importKey: string;
  /** Balance of this row's account just before it (file data, carry-forwards excluded). */
  balanceBefore: number;
}

export interface AccountMapping {
  name: string;
  count: number;
  /** Existing InOutly account id, or null to create a new account. */
  targetId: string | null;
  kind: Account['kind'];
  opening: number;
}

export interface CategoryMapping {
  key: string;
  name: string;
  type: 'in' | 'out';
  count: number;
  targetId: string | null;
  icon: string;
}

export interface ImportPlan {
  rows: PlannedRow[];
  accounts: AccountMapping[];
  categories: CategoryMapping[];
  from: number;
  to: number;
  totalIn: number;
  totalOut: number;
  hasTransfers: boolean;
}

const CARRY_NOTE = /carry\s*-?\s*forward|brought\s*forward|\bc\s*\/\s*f\b|\bb\s*\/\s*f\b|old\s+month|previous\s+month\s+balance/i;
const OPENING_NOTE = /^\s*opening\s+balance\s*$/i;

export function importKeyFor(r: Pick<MMRow, 'date' | 'kind' | 'amount' | 'account' | 'note'>): string {
  return `mm|${r.date}|${r.kind}|${r.amount}|${r.account.toLowerCase()}|${r.note.toLowerCase()}`;
}

function defaultAccountTarget(name: string, accounts: Account[]): { id: string | null; kind: Account['kind'] } {
  const n = name.toLowerCase();
  const byName = accounts.find((a) => a.name.toLowerCase() === n);
  if (byName) return { id: byName.id, kind: byName.kind };
  // Money Manager's default groups: "Cash", "Accounts" (bank accounts), "Card".
  if (n === 'accounts' || n === 'bank accounts' || n === 'bank') {
    const bank = accounts.find((a) => a.kind === 'bank' && !a.archived);
    return { id: bank?.id ?? null, kind: 'bank' };
  }
  if (n === 'cash') {
    const cash = accounts.find((a) => a.kind === 'cash' && !a.archived);
    return { id: cash?.id ?? null, kind: 'cash' };
  }
  if (n === 'card' || n.includes('credit')) return { id: null, kind: 'card' };
  return { id: null, kind: 'other' };
}

export function buildImportPlan(parsed: MMRow[], existing: { accounts: Account[]; categories: Category[]; entries: Entry[] }): ImportPlan {
  const existingKeys = new Set(existing.entries.map((e) => e.importKey).filter(Boolean) as string[]);
  // Oldest first; for identical timestamps the row later in the (newest-first) file is older.
  const asc = [...parsed].sort((a, b) => a.date - b.date || b.index - a.index);

  const balances = new Map<string, number>();
  const accountMap = new Map<string, AccountMapping>();
  const categoryMap = new Map<string, CategoryMapping>();
  const rows: PlannedRow[] = [];
  let totalIn = 0;
  let totalOut = 0;
  let hasTransfers = false;

  const account = (name: string) => {
    let m = accountMap.get(name.toLowerCase());
    if (!m) {
      const t = defaultAccountTarget(name, existing.accounts);
      m = { name, count: 0, targetId: t.id, kind: t.kind, opening: 0 };
      accountMap.set(name.toLowerCase(), m);
    }
    return m;
  };

  for (const r of asc) {
    const importKey = importKeyFor(r);
    const before = balances.get(r.account.toLowerCase()) ?? 0;
    const base = { ...r, importKey, balanceBefore: before };
    const acc = account(r.account);

    if (existingKeys.has(importKey)) {
      rows.push({ ...base, role: 'duplicate', skip: true, reason: 'Already imported' });
      continue;
    }
    if (r.kind === 'unknown') {
      rows.push({ ...base, role: 'unknown', skip: true, reason: `Unknown type "${r.kindRaw}"` });
      continue;
    }
    if (r.kind === 'transfer-in') {
      hasTransfers = true;
      rows.push({ ...base, role: 'transfer-pair', skip: true, reason: 'Other half of a transfer' });
      continue;
    }
    if (r.kind === 'in' && OPENING_NOTE.test(r.note)) {
      acc.opening += r.amount;
      balances.set(r.account.toLowerCase(), before + r.amount);
      rows.push({ ...base, role: 'opening', skip: true, reason: 'Used as opening balance' });
      continue;
    }
    if (r.kind === 'in') {
      const d = new Date(r.date).getDate();
      const tolerance = Math.max(100, Math.round(Math.abs(before) * 0.001));
      const amountLooksLikeBalance = d <= 3 && before > 0 && Math.abs(r.amount - before) <= tolerance;
      if (CARRY_NOTE.test(r.note) || amountLooksLikeBalance) {
        rows.push({
          ...base,
          role: 'carry',
          skip: true,
          reason: CARRY_NOTE.test(r.note) ? 'Manual carry-forward entry' : 'Amount equals the balance carried from last month',
        });
        continue;
      }
    }

    acc.count++;
    if (r.kind === 'transfer') {
      hasTransfers = true;
      const to = account(r.category);
      to.count++;
      balances.set(r.account.toLowerCase(), before - r.amount);
      balances.set(r.category.toLowerCase(), (balances.get(r.category.toLowerCase()) ?? 0) + r.amount);
    } else {
      const type = r.kind;
      const key = `${type}|${r.category.toLowerCase()}`;
      let c = categoryMap.get(key);
      if (!c) {
        const found = existing.categories.find((x) => x.type === type && x.name.toLowerCase() === r.category.toLowerCase());
        c = { key, name: r.category, type, count: 0, targetId: found?.id ?? null, icon: found?.icon ?? guessIcon(r.category) };
        categoryMap.set(key, c);
      }
      c.count++;
      if (type === 'in') totalIn += r.amount;
      else totalOut += r.amount;
      balances.set(r.account.toLowerCase(), before + (type === 'in' ? r.amount : -r.amount));
    }
    rows.push({ ...base, role: 'entry', skip: false });
  }

  return {
    rows,
    accounts: [...accountMap.values()],
    categories: [...categoryMap.values()],
    from: asc[0]?.date ?? 0,
    to: asc[asc.length - 1]?.date ?? 0,
    totalIn,
    totalOut,
    hasTransfers,
  };
}

/* ------------------------------------------------------------------ */
/*  3. Materialize                                                     */
/* ------------------------------------------------------------------ */

export interface MaterializedImport {
  newAccounts: Account[];
  openingAdds: Map<string, number>;
  newCategories: Category[];
  entries: Entry[];
  skipped: number;
}

/** Whether a planned row will be imported, given the user's per-row overrides (keyed by `row.index`). */
export function willImport(r: PlannedRow, overrides: Map<number, boolean>): boolean {
  if (r.role !== 'entry' && r.role !== 'carry') return false;
  return overrides.get(r.index) ?? !r.skip;
}

/**
 * Turns a plan into concrete records. `overrides` holds the user's choices from the
 * preview (e.g. keeping a flagged carry-forward that was actually real income).
 */
export function materializeImport(
  plan: ImportPlan,
  overrides: Map<number, boolean>,
  existing: { categories: Category[] },
  ids: () => string,
  now = Date.now(),
): MaterializedImport {
  const newAccounts: Account[] = [];
  const accountIds = new Map<string, string>();
  const openingAdds = new Map<string, number>();
  let order = 100;

  for (const m of plan.accounts) {
    let id = m.targetId;
    if (!id) {
      id = ids();
      newAccounts.push({
        id,
        name: m.name === 'Accounts' ? 'Bank' : m.name,
        kind: m.kind,
        icon: m.kind === 'cash' ? 'cash' : m.kind === 'bank' ? 'bank' : m.kind === 'card' ? 'card' : 'wallet',
        color: PALETTE[(newAccounts.length + 2) % PALETTE.length],
        openingBalance: 0,
        order: order++,
        archived: false,
        createdAt: now,
      });
    }
    accountIds.set(m.name.toLowerCase(), id);
    if (m.opening) openingAdds.set(id, (openingAdds.get(id) ?? 0) + m.opening);
  }

  const newCategories: Category[] = [];
  const categoryIds = new Map<string, string>();
  const nextOrder = { in: 0, out: 0 };
  for (const c of existing.categories) nextOrder[c.type] = Math.max(nextOrder[c.type], c.order + 1);
  for (const c of plan.categories) {
    let id = c.targetId;
    if (!id) {
      id = ids();
      newCategories.push({
        id,
        name: c.name,
        type: c.type,
        icon: c.icon,
        color: PALETTE[(newCategories.length * 3 + 1) % PALETTE.length],
        order: nextOrder[c.type]++,
        archived: false,
        createdAt: now,
      });
    }
    categoryIds.set(c.key, id);
  }

  const entries: Entry[] = [];
  let skipped = 0;
  plan.rows.forEach((r, position) => {
    if (!willImport(r, overrides)) {
      skipped++;
      return;
    }
    const accountId = accountIds.get(r.account.toLowerCase())!;
    const base = {
      id: ids(),
      amount: r.amount,
      accountId,
      note: r.note || r.description || r.category,
      date: r.date,
      createdAt: now + position,
      updatedAt: now,
      deletedAt: 0,
      importKey: r.importKey,
    };
    if (r.kind === 'transfer') {
      entries.push({ ...base, type: 'transfer', toAccountId: accountIds.get(r.category.toLowerCase()) });
    } else if (r.kind === 'in' || r.kind === 'out') {
      // A carry-forward the user chose to keep is imported as plain income.
      const key = `${r.kind}|${r.category.toLowerCase()}`;
      let categoryId = categoryIds.get(key);
      if (!categoryId) {
        const fallback = existing.categories.find((c) => c.type === r.kind && c.name.toLowerCase() === 'other');
        categoryId = fallback?.id;
      }
      entries.push({ ...base, type: r.kind, categoryId });
    }
  });

  return { newAccounts, openingAdds, newCategories, entries, skipped };
}
