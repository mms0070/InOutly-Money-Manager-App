import { describe, expect, it } from 'vitest';
import { figureEms, splitFigure, textEms } from './digits';
import { formatMoney } from './money';

const text = (s: string) => splitFigure(s).map((g) => g.ch).join('');

describe('splitFigure', () => {
  it('keeps every character of real figures', () => {
    expect(text(formatMoney(103451425, { currency: 'PKR', style: 'intl' }))).toBe('Rs1,034,514.25');
    expect(text(formatMoney(-50000, { currency: 'PKR', style: 'intl' }))).toBe('−Rs500');
    expect(text(formatMoney(103451400, { currency: 'INR', style: 'lakh' }))).toBe('₹10,34,514');
  });
  it('keys digits by place, so the units digit stays the units digit', () => {
    const a = splitFigure('Rs 999');
    const b = splitFigure('Rs 1,000');
    expect(a.filter((g) => g.kind === 'digit').map((g) => g.key)).toEqual(['i2', 'i1', 'i0']);
    expect(b.filter((g) => g.kind === 'digit').map((g) => g.key)).toEqual(['i3', 'i2', 'i1', 'i0']);
    expect(b.find((g) => g.kind === 'sep')?.key).toBe('s3');
  });
  it('never repeats a key', () => {
    for (const s of ['Rs 12,34,56,789.05', '0', '−$ 1.10']) {
      const keys = splitFigure(s).map((g) => g.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
  it('shows unusual text as it is', () => {
    expect(splitFigure('—')).toEqual([{ key: 'text', ch: '—', kind: 'prefix' }]);
  });
});

describe('figureEms', () => {
  it('grows with the length of the figure', () => {
    expect(figureEms(splitFigure('Rs 1,034,514.25'))).toBeGreaterThan(figureEms(splitFigure('Rs 908,214')));
  });
});

describe('textEms', () => {
  it('counts separators as narrow and digits and signs as wide', () => {
    expect(textEms('1,090.25')).toBeCloseTo(6 * 0.62 + 2 * 0.28);
    expect(textEms('−1,090.25')).toBeGreaterThan(textEms('1,090.25'));
    expect(textEms('')).toBe(0);
  });
});
