/**
 * Guilloché: the fine, interlaced line work engraved on banknotes and watch dials.
 * Drawn from simple sine waves and returned as SVG images for use as CSS masks, so the
 * colour and the moving light come from the page's own theme.
 */

const TAU = Math.PI * 2;
const n = (v: number) => (Math.round(v * 10) / 10).toString();

/** A closed curve around (c, c) whose radius swings in and out `lobes` times. */
export function rosettePath(c: number, radius: number, depth: number, lobes: number, phase: number): string {
  const steps = lobes * 14;
  let d = '';
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * TAU;
    const r = radius + depth * Math.sin(a * lobes + phase);
    d += `${i ? 'L' : 'M'}${n(c + Math.cos(a) * r)} ${n(c + Math.sin(a) * r)}`;
  }
  return `${d}Z`;
}

interface Line {
  d: string;
  /** 0–1. Outer rings are fainter, so the engraving fades out instead of stopping. */
  strength: number;
}

const svg = (size: number, lines: Line[], stroke: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><g fill="none" stroke="#000" stroke-width="${stroke}">${lines
      .map((l) => `<path stroke-opacity="${l.strength}" d="${l.d}"/>`)
      .join('')}</g></svg>`,
  )}")`;

type Band = [radius: number, depth: number, lobes: number, lines: number, strength: number];

function rings(size: number, bands: Band[], stroke: number): string {
  const out: Line[] = [];
  for (const [r, depth, lobes, lines, strength] of bands) {
    for (let i = 0; i < lines; i++) out.push({ d: rosettePath(size / 2, r, depth, lobes, (i / lines) * TAU), strength });
  }
  return svg(size, out, stroke);
}

const cache = new Map<string, string>();
const once = (key: string, make: () => string) => {
  let v = cache.get(key);
  if (!v) cache.set(key, (v = make()));
  return v;
};

/** Concentric engraved medallion, like the one behind a portrait on a banknote. */
export const medallion = () =>
  once('medallion', () =>
    rings(
      600,
      [
        [108, 15, 24, 5, 1],
        [156, 20, 30, 6, 0.62],
        [214, 27, 36, 6, 0.24],
        [276, 18, 48, 3, 0.12],
      ],
      0.8,
    ),
  );

/** The same line work in a small size with fewer, bolder lines, for the corner of a card. */
export const rosette = () =>
  once('rosette', () =>
    rings(
      240,
      [
        [30, 9, 12, 4, 1],
        [58, 12, 18, 5, 0.75],
        [94, 15, 24, 5, 0.42],
      ],
      0.75,
    ),
  );
