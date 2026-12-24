import { describe, expect, it } from 'vitest';
import { nearestIndex, niceTicks, ringArcs, ringSegment, smoothPath, type Point } from './chart';

const TAU = Math.PI * 2;

/** Every y value used by a path made of M and C commands. */
const ys = (d: string) => [...d.matchAll(/-?[\d.]+,(-?[\d.]+)/g)].map((m) => Number(m[1]));

describe('smoothPath', () => {
  it('passes through every point and never goes above or below the data', () => {
    const pts: Point[] = [[0, 50], [10, 50], [20, 5], [30, 7], [40, 90], [50, 88]];
    const d = smoothPath(pts);
    for (const [x, y] of pts) expect(d).toContain(`${x},${y}`);
    expect(Math.min(...ys(d))).toBeGreaterThanOrEqual(5);
    expect(Math.max(...ys(d))).toBeLessThanOrEqual(90);
  });
  it('handles empty and single-point data', () => {
    expect(smoothPath([])).toBe('');
    expect(smoothPath([[3, 4]])).toBe('M3,4');
  });
});

describe('niceTicks', () => {
  it('uses round steps that cover the range', () => {
    expect(niceTicks(0, 143600)).toEqual([0, 50000, 100000, 150000]);
    const t = niceTicks(834_214, 1_034_514);
    expect(t[0]).toBeLessThanOrEqual(834_214);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(1_034_514);
    expect(new Set(t.slice(1).map((v, i) => Math.round(v - t[i]))).size).toBe(1);
  });
  it('copes with a flat line, zero and negative balances', () => {
    expect(niceTicks(0, 0).length).toBeGreaterThan(1);
    expect(niceTicks(500, 500)[0]).toBeLessThan(500);
    const t = niceTicks(-300, 200);
    expect(t).toContain(0);
    expect(t[0]).toBeLessThanOrEqual(-300);
  });
});

describe('ringArcs', () => {
  it('fills the whole circle in order', () => {
    const arcs = ringArcs([50, 30, 20]);
    expect(arcs[0].start).toBe(0);
    expect(arcs[2].end).toBeCloseTo(TAU);
    expect(arcs[0].end - arcs[0].start).toBeCloseTo(TAU / 2);
  });
  it('keeps tiny slices visible without breaking the total', () => {
    const arcs = ringArcs([1000, 1, 1]);
    expect(arcs[1].end - arcs[1].start).toBeCloseTo(0.09);
    expect(arcs[2].end).toBeCloseTo(TAU);
  });
  it('returns nothing when there is nothing to show', () => {
    expect(ringArcs([])).toEqual([]);
    expect(ringArcs([0, 0])).toEqual([]);
  });
});

describe('ringSegment', () => {
  it('draws a full ring for a single slice and a closed shape otherwise', () => {
    expect(ringSegment(100, 60, 90, { start: 0, end: TAU })).not.toContain('NaN');
    const d = ringSegment(100, 60, 90, { start: 0, end: 1 });
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d).not.toContain('NaN');
  });
});

describe('nearestIndex', () => {
  it('snaps to the closest point and stays in range', () => {
    expect(nearestIndex(0, 0, 100, 5)).toBe(0);
    expect(nearestIndex(60, 0, 100, 5)).toBe(2);
    expect(nearestIndex(999, 0, 100, 5)).toBe(4);
    expect(nearestIndex(-5, 0, 100, 5)).toBe(0);
    expect(nearestIndex(5, 0, 100, 1)).toBe(0);
  });
});
