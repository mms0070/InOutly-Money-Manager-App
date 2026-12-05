import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultAccounts, defaultCategories } from '../db/defaults';
import { buildLedger } from '../lib/ledger';
import { readHtmlTable } from './htmlTable';
import { buildImportPlan, materializeImport, rowsFromTable, splitEmoji, willImport } from './moneyManager';

const SAMPLE = `<html><body><table>
<tr><td>Date</td><td>Account</td><td>Category</td><td>Subcategory</td><td>Note</td><td>PKR</td><td>Income/Expense</td><td>Description</td><td>Amount</td><td>Currency</td><td>Account</td></tr>
<tr><td>01/12/2026 12:10:49</td><td>Accounts</td><td>👬🏻 Social Life</td><td></td><td>Internet Bill</td><td>3058.0</td><td>Expense</td><td></td><td>3058.0</td><td>PKR</td><td>3058.0</td></tr>
<tr><td>01/12/2026 12:09:57</td><td>Accounts</td><td>💵 Petty cash</td><td></td><td>Old Month Carry Forward</td><td>1500.0</td><td>Income</td><td></td><td>1500.0</td><td>PKR</td><td>1500.0</td></tr>
<tr><td>30/11/2026 20:26:44</td><td>Accounts</td><td>🍜 Food</td><td></td><td>Dahi &amp; Egg</td><td>500.0</td><td>Expense</td><td></td><td>500.0</td><td>PKR</td><td>500.0</td></tr>
<tr><td>10/11/2026 22:01:29</td><td>Accounts</td><td>Other</td><td></td><td>Opening Balance</td><td>2000.0</td><td>Income</td><td></td><td>2000.0</td><td>PKR</td><td>2000.0</td></tr>
</table></body></html>`;

const existing = () => ({ accounts: defaultAccounts(0), categories: defaultCategories(0), entries: [] });
let n = 0;
const ids = () => `id${++n}`;

describe('Money Manager import', () => {
  it('splits emoji (incl. skin-tone modifiers) from category names', () => {
    expect(splitEmoji('🧘🏼 Health')).toEqual({ emoji: '🧘🏼', name: 'Health' });
    expect(splitEmoji('Other')).toEqual({ emoji: '', name: 'Other' });
  });

  it('parses the HTML ".xls" export', () => {
    const rows = rowsFromTable(readHtmlTable(SAMPLE));
    expect(rows).toHaveLength(4);
    expect(rows[2]).toMatchObject({ note: 'Dahi & Egg', amount: 50000, kind: 'out', category: 'Food' });
    expect(new Date(rows[0].date).getHours()).toBe(12);
  });

  it('uses "Opening Balance" as opening and skips carry-forwards by default', () => {
    const plan = buildImportPlan(rowsFromTable(readHtmlTable(SAMPLE)), existing());
    const roles = plan.rows.map((r) => [r.note, r.role]);
    expect(roles).toEqual([
      ['Opening Balance', 'opening'],
      ['Dahi & Egg', 'entry'],
      ['Old Month Carry Forward', 'carry'],
      ['Internet Bill', 'entry'],
    ]);
    expect(plan.accounts[0]).toMatchObject({ name: 'Accounts', targetId: 'acc-bank', opening: 200000 });
    const m = materializeImport(plan, new Map(), { categories: defaultCategories(0) }, ids, 1000);
    expect(m.entries).toHaveLength(2);
    expect(m.openingAdds.get('acc-bank')).toBe(200000);
    // "Social Life" is new; "Food" maps onto the default category.
    expect(m.newCategories.map((c) => c.name)).toEqual(['Social Life']);
    expect(m.entries.find((e) => e.note === 'Dahi & Egg')?.categoryId).toBe('cat-out-food');
  });

  it('lets the user keep a flagged carry-forward', () => {
    const plan = buildImportPlan(rowsFromTable(readHtmlTable(SAMPLE)), existing());
    const carry = plan.rows.find((r) => r.role === 'carry')!;
    expect(willImport(carry, new Map([[carry.index, true]]))).toBe(true);
  });

  it('detects duplicates on re-import', () => {
    const plan = buildImportPlan(rowsFromTable(readHtmlTable(SAMPLE)), existing());
    const m = materializeImport(plan, new Map(), { categories: defaultCategories(0) }, ids, 1000);
    const again = buildImportPlan(rowsFromTable(readHtmlTable(SAMPLE)), { ...existing(), entries: m.entries });
    expect(again.rows.filter((r) => r.role === 'duplicate')).toHaveLength(2);
  });

  // Uses the developer's real export when present (git-ignored, local only).
  const real = resolve(import.meta.dirname, '../../dev-data/money-manager-export.xls');
  it.skipIf(!existsSync(real))('real export: balance matches the hand-checked figure', () => {
    const rows = rowsFromTable(readHtmlTable(readFileSync(real, 'utf8')));
    const plan = buildImportPlan(rows, existing());
    expect(plan.rows.filter((r) => r.role === 'carry')).toHaveLength(2);
    const m = materializeImport(plan, new Map(), { categories: defaultCategories(0) }, ids, 1000);
    const accounts = defaultAccounts(0).map((a) => ({ ...a, openingBalance: a.openingBalance + (m.openingAdds.get(a.id) ?? 0) }));
    const ledger = buildLedger(m.entries, accounts);
    expect(ledger.totalNow).toBe(103_451_425); // Rs 1,034,514.25
  });
});
