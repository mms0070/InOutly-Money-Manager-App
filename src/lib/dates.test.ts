import { describe, expect, it } from 'vitest';
import { format, periodCaption, periodFor, periodLabel, periodTitle, shiftPeriod, type Period } from './dates';

const T = (d: string) => new Date(d).getTime();
const day = (ts: number) => format(ts, 'yyyy-MM-dd HH:mm');

describe('report periods', () => {
  const anchor = T('2026-12-06T15:00:00');

  it('last 7 days ends today and starts 6 days back', () => {
    const p = periodFor('last7', anchor, 1);
    expect(day(p.start)).toBe('2026-11-30 00:00');
    expect(day(p.end)).toBe('2026-12-06 23:59');
  });

  it('last 30 days covers exactly 30 calendar days', () => {
    const p = periodFor('last30', anchor, 1);
    expect(day(p.start)).toBe('2026-11-07 00:00');
    expect(day(p.end)).toBe('2026-12-06 23:59');
  });

  it('rolling periods step back by their own length', () => {
    const p = shiftPeriod(periodFor('last7', anchor, 1), -1, 1);
    expect(day(p.start)).toBe('2026-11-23 00:00');
    expect(day(p.end)).toBe('2026-11-29 23:59');
    expect(periodCaption(p)).toBe('7 days');
  });

  it('a custom range moves by its own number of days', () => {
    const dec: Period = { kind: 'custom', start: T('2026-12-01T00:00:00'), end: T('2026-12-10T23:59:59.999') };
    const p = shiftPeriod(dec, -1, 1);
    expect(day(p.start)).toBe('2026-11-21 00:00');
    expect(day(p.end)).toBe('2026-11-30 23:59');
  });

  it('labels ranges and months', () => {
    expect(periodLabel(periodFor('month', anchor, 1))).toBe('December 2026');
    expect(periodLabel(periodFor('year', anchor, 1))).toBe('2026');
    const span: Period = { kind: 'custom', start: T('2026-11-25T00:00:00'), end: T('2027-01-05T23:59:59') };
    expect(periodLabel(span)).toBe('25 Nov 2026 – 5 Jan 2027');
    expect(periodTitle({ kind: 'custom', start: T('2026-12-01T00:00:00'), end: T('2026-12-31T23:59:59') })).toBe('1 Dec – 31 Dec 2026');
  });

  it('only rolling periods get a caption', () => {
    expect(periodCaption(periodFor('month', anchor, 1))).toBeNull();
    expect(periodCaption(periodFor('last30', Date.now(), 1))).toBe('Last 30 days');
  });
});
