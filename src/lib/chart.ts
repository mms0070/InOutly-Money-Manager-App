/** Small geometry helpers for the app's own charts (no chart library). */

export type Point = readonly [x: number, y: number];

const f = (v: number) => (Math.round(v * 100) / 100).toString();

/**
 * Smooth line through the points that never overshoots them (monotone cubic), so a balance
 * line can't show a high or low that didn't happen.
 */
export function smoothPath(pts: readonly Point[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${f(pts[0][0])},${f(pts[0][1])}`;
  const n = pts.length;
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) slope.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0] || 1));
  const tan: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i++) {
    const a = slope[i - 1];
    const b = slope[i];
    tan.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  }
  tan.push(slope[n - 2]);
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const h = (x1 - x0) / 3;
    d += `C${f(x0 + h)},${f(y0 + tan[i] * h)} ${f(x1 - h)},${f(y1 - tan[i + 1] * h)} ${f(x1)},${f(y1)}`;
  }
  return d;
}

/** Round axis steps (1, 2, 2.5 or 5 × a power of ten) covering min…max. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!(max > min)) {
    const pad = Math.abs(max) || 1;
    return niceTicks(min - pad / 2, max + pad / 2, count);
  }
  const raw = (max - min) / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw * 0.999) ?? 10 * mag;
  const lo = Math.floor(min / step + 1e-9);
  const hi = Math.ceil(max / step - 1e-9);
  return Array.from({ length: hi - lo + 1 }, (_, i) => (lo + i) * step);
}

export interface Arc {
  start: number;
  end: number;
}

/** Splits a circle between the values, keeping very small slices wide enough to see and tap. */
export function ringArcs(values: readonly number[], minAngle = 0.09): Arc[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return [];
  const TAU = Math.PI * 2;
  const raw = values.map((v) => (v / total) * TAU);
  const small = raw.map((a) => a > 0 && a < minAngle);
  const extra = raw.reduce((s, a, i) => s + (small[i] ? minAngle - a : 0), 0);
  const big = raw.reduce((s, a, i) => s + (small[i] ? 0 : a), 0);
  let at = 0;
  return raw.map((a, i) => {
    const size = a <= 0 ? 0 : small[i] ? minAngle : a - (extra * a) / big;
    const arc = { start: at, end: at + size };
    at += size;
    return arc;
  });
}

/** A ring segment from 12 o'clock, clockwise, with a gap at each side and softly rounded corners. */
export function ringSegment(c: number, inner: number, outer: number, arc: Arc, gap = 2, corner = 4): string {
  const full = arc.end - arc.start >= Math.PI * 2 - 1e-6;
  const at = (r: number, a: number): Point => [c + Math.sin(a) * r, c - Math.cos(a) * r];
  const p = (pt: Point) => `${f(pt[0])},${f(pt[1])}`;
  if (full) {
    const half = Math.PI;
    return `M${p(at(outer, 0))}A${outer},${outer} 0 1 1 ${p(at(outer, half))}A${outer},${outer} 0 1 1 ${p(at(outer, 0))}ZM${p(at(inner, 0))}A${inner},${inner} 0 1 0 ${p(at(inner, half))}A${inner},${inner} 0 1 0 ${p(at(inner, 0))}Z`;
  }
  const go = gap / 2 / outer;
  const gi = gap / 2 / inner;
  const o0 = arc.start + go;
  const o1 = arc.end - go;
  const i0 = arc.start + gi;
  const i1 = arc.end - gi;
  if (o1 <= o0) return '';
  const k = Math.max(0, Math.min(corner, (outer - inner) / 2, ((o1 - o0) * outer) / 2.2, ((i1 - i0) * inner) / 2.2));
  const co = k / outer;
  const ci = k / inner;
  const largeO = o1 - o0 - 2 * co > Math.PI ? 1 : 0;
  const largeI = i1 - i0 - 2 * ci > Math.PI ? 1 : 0;
  return [
    `M${p(at(outer, o0 + co))}`,
    `A${f(outer)},${f(outer)} 0 ${largeO} 1 ${p(at(outer, o1 - co))}`,
    `Q${p(at(outer, o1))} ${p(at(outer - k, o1))}`,
    `L${p(at(inner + k, i1))}`,
    `Q${p(at(inner, i1))} ${p(at(inner, i1 - ci))}`,
    `A${f(inner)},${f(inner)} 0 ${largeI} 0 ${p(at(inner, i0 + ci))}`,
    `Q${p(at(inner, i0))} ${p(at(inner + k, i0))}`,
    `L${p(at(outer - k, o0))}`,
    `Q${p(at(outer, o0))} ${p(at(outer, o0 + co))}Z`,
  ].join('');
}

/** Index of the point nearest to `x`, for evenly spaced points between `from` and `to`. */
export function nearestIndex(x: number, from: number, to: number, count: number): number {
  if (count <= 1) return 0;
  const i = Math.round(((x - from) / (to - from || 1)) * (count - 1));
  return Math.max(0, Math.min(count - 1, i));
}
