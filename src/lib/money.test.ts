import { describe, expect, it } from 'vitest';
import { formatCompact, formatMoney, parseMinor } from './money';
import { evaluate } from './calc';

describe('money', () => {
  const pk = { currency: 'PKR', style: 'intl' as const };
  it('formats PKR and hides .00', () => {
    expect(formatMoney(103_451_425, pk)).toBe('Rs 1,034,514.25');
    expect(formatMoney(10_000, pk)).toBe('Rs 100');
    expect(formatMoney(-50_000, pk)).toBe('−Rs 500');
    expect(formatMoney(103_451_425, { ...pk, style: 'lakh' })).toBe('Rs 10,34,514.25');
  });
  it('parses user text into minor units without float errors', () => {
    expect(parseMinor('1,047,466.89')).toBe(104_746_689);
    expect(parseMinor('0.1')).toBe(10);
    expect(parseMinor('abc')).toBeNull();
  });
  it('compacts', () => {
    expect(formatCompact(103_451_425, 'intl')).toBe('1M');
    expect(formatCompact(103_451_425, 'lakh')).toBe('10.3L');
  });
});

describe('calculator', () => {
  it('respects precedence and ignores a trailing operator', () => {
    expect(evaluate('1200+350')).toBe(1550);
    expect(evaluate('100+2×3')).toBe(106);
    expect(evaluate('90÷4')).toBe(22.5);
    expect(evaluate('500−')).toBe(500);
    expect(evaluate('5÷0')).toBeNull();
  });
});
