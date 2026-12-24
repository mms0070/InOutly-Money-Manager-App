import { motion, useInView } from 'motion/react';
import { useMemo } from 'react';
import { niceTicks } from '../../lib/chart';
import { useScrub, useWidth } from './useChart';

export interface FlowBucket {
  label: string;
  in: number;
  out: number;
}

/** A column with a flat base and softly rounded top. */
function column(x: number, w: number, top: number, base: number): string {
  const r = Math.min(4, w / 2, Math.max(0, base - top));
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`;
}

/** Money in beside money out for each day, week or month. Slide or tap to read one. */
export function FlowBars({ data, height, label, formatY, onScrub }: { data: FlowBucket[]; height: number; label: string; formatY: (v: number) => string; onScrub?: (i: number | null) => void }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const seen = useInView(ref, { once: true, amount: 0.4 });
  const x0 = 46;
  const x1 = Math.max(x0 + 1, W - 10);
  const y0 = 10;
  const y1 = height - 24;
  const ticks = useMemo(() => niceTicks(0, Math.max(1, ...data.map((d) => Math.max(d.in, d.out))), 4), [data]);
  const max = ticks[ticks.length - 1];
  const y = (v: number) => y1 - (v / max) * (y1 - y0);
  const band = (x1 - x0) / Math.max(1, data.length);
  const w = Math.max(2, Math.min(16, (band * 0.72 - 2) / 2));
  const { at, bind } = useScrub({ count: data.length, toIndex: (x) => Math.max(0, Math.min(data.length - 1, Math.floor((x - x0) / band))), onChange: onScrub });
  const longest = Math.max(...data.map((d) => d.label.length));
  const every = Math.max(1, Math.ceil((longest * 6.4 + 10) / band));

  return (
    <div ref={ref} role="img" aria-label={label} tabIndex={0} className="relative touch-pan-y select-none outline-offset-[-2px]" style={{ height }} {...bind}>
      {W > 0 && (
        <svg width={W} height={height} className="block" aria-hidden>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x0} x2={x1} y1={y(t)} y2={y(t)} stroke="var(--border)" />
              <text x={x0 - 8} y={y(t)} dy="0.34em" textAnchor="end" className="tnum fill-text-3 text-[11px]">
                {formatY(t)}
              </text>
            </g>
          ))}
          {at !== null && <rect x={x0 + at * band} y={y0 - 6} width={band} height={y1 - y0 + 6} rx={Math.min(8, band / 3)} fill="var(--surface-3)" opacity={0.7} />}
          {data.map((d, i) => {
            const mid = x0 + (i + 0.5) * band;
            const grow = { duration: 0.55, delay: Math.min(0.4, i * 0.03), ease: [0.16, 1, 0.3, 1] as const };
            return (
              <g key={i} opacity={at === null || at === i ? 1 : 0.35} className="transition-opacity duration-150">
                {d.in > 0 && (
                  <motion.path d={column(mid - w - 1, w, Math.min(y(d.in), y1 - 2), y1)} fill="var(--in)" initial={{ scaleY: 0 }} animate={{ scaleY: seen ? 1 : 0 }} transition={grow} style={{ transformBox: 'fill-box', originY: 1 }} />
                )}
                {d.out > 0 && (
                  <motion.path d={column(mid + 1, w, Math.min(y(d.out), y1 - 2), y1)} fill="var(--out)" initial={{ scaleY: 0 }} animate={{ scaleY: seen ? 1 : 0 }} transition={grow} style={{ transformBox: 'fill-box', originY: 1 }} />
                )}
                {i % every === 0 && (
                  <text x={mid} y={height - 6} textAnchor="middle" className={`text-[11px] ${at === i ? 'fill-text' : 'fill-text-3'}`}>
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
