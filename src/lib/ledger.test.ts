import { describe, expect, it } from 'vitest';
import type { Account, Entry } from '../db/types';
import { balanceAt, buildLedger, groupDays, summarize, buildNoteIndex, matchNotes } from './ledger';

const acc = (id: string, opening = 0): Account => ({
  id, name: id, kind: 'bank', icon: 'bank', color: '#000', openingBalance: opening, order: 0, archived: false, createdAt: 0,
});

let seq = 0;
const e = (p: Partial<Entry> & Pick<Entry, 'type' | 'amount' | 'date'>): Entry => ({
  id: `e${++seq}`, accountId: 'bank', note: '', createdAt: seq, updatedAt: 0, deletedAt: 0, ...p,
});

const T = (d: string) => new Date(d).getTime();

describe('ledger', () => {
  const accounts = [acc('bank', 100_000), acc('cash', 0)];
  const entries: Entry[] = [
    e({ type: 'out', amount: 1_100_00, date: T('2026-12-05T10:38:00'), note: 'Mom Test' }),
    e({ type: 'out', amount: 560_00, date: T('2026-12-05T16:35:13'), note: 'Chicken' }),
    e({ type: 'in', amount: 5_000_00, date: T('2026-12-04T09:00:00'), note: 'Salary' }),
    e({ type: 'transfer', amount: 1_000_00, date: T('2026-12-05T12:00:00'), toAccountId: 'cash' }),
    e({ type: 'out', amount: 999_00, date: T('2026-12-05T13:00:00'), deletedAt: 1 }), // in trash
    e({ type: 'out', amount: 200_00, date: T('2026-12-05T18:00:00'), accountId: 'cash', note: 'Dahi' }),
  ];
  const ledger = buildLedger(entries, accounts);

  it('computes running balances oldest → newest and ignores trashed entries', () => {
    expect(ledger.rows.map((r) => r.entry.note || r.entry.type)).toEqual(['Salary', 'Mom Test', 'transfer', 'Chicken', 'Dahi']);
    expect(ledger.rows.map((r) => r.totalAfter)).toEqual([600_000, 490_000, 490_000, 434_000, 414_000]);
    expect(ledger.totalNow).toBe(414_000);
    expect(ledger.byAccountNow.get('bank')).toBe(334_000);
    expect(ledger.byAccountNow.get('cash')).toBe(80_000);
  });

  it('backdated entries slot into place and change every later balance', () => {
    const withBackdated = buildLedger([...entries, e({ type: 'out', amount: 10_00, date: T('2026-12-04T08:00:00') })], accounts);
    expect(withBackdated.rows[0].totalAfter).toBe(99_000);
    expect(withBackdated.totalNow).toBe(413_000);
  });

  it('groups days newest first with closing on top and opening below', () => {
    const days = groupDays(ledger, T('2026-12-01T00:00:00'), T('2026-12-31T23:59:59'), null);
    expect(days.map((d) => d.key)).toEqual(['2026-12-05', '2026-12-04']);
    const dec5 = days[0];
    expect(dec5.rows[0].entry.note).toBe('Dahi'); // newest first
    expect(dec5.closing).toBe(414_000);
    expect(dec5.opening).toBe(600_000);
    expect(dec5.opening + dec5.in - dec5.out).toBe(dec5.closing);
  });

  it('per-account view uses that account’s own running balance', () => {
    const days = groupDays(ledger, T('2026-12-05T00:00:00'), T('2026-12-05T23:59:59'), 'bank');
    const rows = days[0].rows;
    expect(rows.map((r) => r.entry.note || r.entry.type)).toEqual(['Chicken', 'transfer', 'Mom Test']);
    expect(days[0].closing).toBe(334_000);
    expect(days[0].opening).toBe(600_000);
  });

  it('balanceAt is inclusive of the exact moment', () => {
    expect(balanceAt(ledger, T('2026-12-05T10:38:00'), null)).toBe(490_000);
    expect(balanceAt(ledger, T('2026-12-05T10:37:59'), null)).toBe(600_000);
    expect(balanceAt(ledger, T('2020-01-01'), 'bank')).toBe(100_000);
  });

  it('summaries exclude transfers and adjustments from In/Out but keep the balance identity', () => {
    const withAdj = buildLedger([...entries, e({ type: 'in', amount: 10_00, date: T('2026-12-05T20:00:00'), adjustment: true })], accounts);
    const s = summarize(withAdj, T('2026-12-01'), T('2026-12-31T23:59:59'), null);
    expect(s.in).toBe(500_000);
    expect(s.out).toBe(186_000);
    expect(s.adjustments).toBe(1_000);
    expect(s.opening + s.in - s.out + s.adjustments).toBe(s.closing);
    const bank = summarize(withAdj, T('2026-12-01'), T('2026-12-31T23:59:59'), 'bank');
    expect(bank.transfersOut).toBe(100_000);
    expect(bank.opening + bank.in - bank.out + bank.adjustments + bank.transfersIn - bank.transfersOut).toBe(bank.closing);
  });

  it('suggests past notes with their category/account', () => {
    const idx = buildNoteIndex([...entries, e({ type: 'out', amount: 1, date: 1, note: 'Desi Aata', categoryId: 'food' })]);
    const m = matchNotes(idx, 'd', 'out');
    expect(m.map((s) => s.note)).toEqual(['Dahi', 'Desi Aata']);
    expect(m[1].categoryId).toBe('food');
  });
});
