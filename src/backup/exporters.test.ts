import { describe, expect, it } from 'vitest';
import type { Account, Category, Entry } from '../db/types';
import { DEFAULT_REPORT_OPTIONS } from '../db/types';
import type { AppData } from '../state/data';
import { buildLedger } from '../lib/ledger';
import { amountTone, buildExportRows, cellText, pdfSafe, reportColumns, type ExportSpec } from './exporters';

const T = (d: string) => new Date(d).getTime();
const acc = (id: string, opening = 0): Account => ({ id, name: id === 'bank' ? 'Bank' : 'Cash', kind: 'bank', icon: 'bank', color: '#000', openingBalance: opening, order: 0, archived: false, createdAt: 0 });
let seq = 0;
const e = (p: Partial<Entry> & Pick<Entry, 'type' | 'amount' | 'date'>): Entry => ({ id: `e${++seq}`, accountId: 'bank', note: '', createdAt: seq, updatedAt: 0, deletedAt: 0, ...p });

const accounts = [acc('bank', 100_000), acc('cash')];
const food = { id: 'food', name: 'Food' } as Category;
const entries = [
  e({ type: 'in', amount: 50_000, date: T('2026-12-01T09:00:00'), note: 'Salary' }),
  e({ type: 'out', amount: 2_500, date: T('2026-12-02T13:00:00'), note: 'Lunch', categoryId: 'food' }),
  e({ type: 'transfer', amount: 10_000, date: T('2026-12-03T10:00:00'), toAccountId: 'cash', note: 'ATM' }),
];
const data = {
  ledger: buildLedger(entries, accounts),
  accountById: new Map(accounts.map((a) => [a.id, a])),
  categoryById: new Map([[food.id, food]]),
} as unknown as AppData;
const spec = (over: Partial<ExportSpec> = {}): ExportSpec => ({ start: T('2026-12-01T00:00:00'), end: T('2026-12-31T23:59:59'), scope: null, title: 't', currency: 'PKR', options: DEFAULT_REPORT_OPTIONS, ...over });

describe('report columns', () => {
  it('always keeps date, note and balance', () => {
    const cols = reportColumns({ ...DEFAULT_REPORT_OPTIONS, category: false, account: false, amounts: 'combined' });
    expect(cols).toEqual(['date', 'note', 'amount', 'balance']);
  });

  it('separate In/Out with every optional column', () => {
    expect(reportColumns({ ...DEFAULT_REPORT_OPTIONS, time: true }, true)).toEqual(['date', 'time', 'type', 'note', 'category', 'account', 'in', 'out', 'balance']);
  });
});

describe('report rows', () => {
  it('newest first by default and oldest first on request', () => {
    expect(buildExportRows(data, spec()).map((r) => r.note)).toEqual(['ATM', 'Lunch', 'Salary']);
    expect(buildExportRows(data, spec({ options: { ...DEFAULT_REPORT_OPTIONS, order: 'oldest' } })).map((r) => r.note)).toEqual(['Salary', 'Lunch', 'ATM']);
  });

  it('filters to money out only, keeping the running balance', () => {
    const rows = buildExportRows(data, spec({ options: { ...DEFAULT_REPORT_OPTIONS, show: 'out' } }));
    expect(rows.map((r) => r.note)).toEqual(['Lunch']);
    expect(rows[0].balance).toBe(1475);
  });

  it('one-column amounts are signed and coloured', () => {
    const [atm, lunch, salary] = buildExportRows(data, spec());
    expect(cellText(salary, 'amount')).toBe('+500.00');
    expect(amountTone(salary, 'amount')).toBe('in');
    expect(cellText(lunch, 'amount')).toBe('-25.00');
    expect(amountTone(lunch, 'amount')).toBe('out');
    expect(cellText(atm, 'amount')).toBe('100.00');
    expect(amountTone(atm, 'amount')).toBe('transfer');
  });

  it('a single account sees a transfer as money out', () => {
    const atm = buildExportRows(data, spec({ scope: 'bank' }))[0];
    expect(cellText(atm, 'amount')).toBe('-100.00');
    expect(atm.balance).toBe(1375);
  });
});

describe('pdfSafe', () => {
  it('turns typographic punctuation into plain text', () => {
    expect(pdfSafe('Rent – December “paid”… → done')).toBe('Rent - December "paid"... > done');
  });

  it('drops characters the PDF font cannot draw', () => {
    expect(pdfSafe('Chai ☕ with Ali')).toBe('Chai with Ali');
    expect(pdfSafe('دودھ')).toBe('(text not shown)');
    expect(pdfSafe('Café')).toBe('Café');
  });
});
