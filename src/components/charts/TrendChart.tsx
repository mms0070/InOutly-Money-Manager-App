import { motion, useInView, useReducedMotion } from 'motion/react';
import { useId, useMemo } from 'react';
import { nearestIndex, niceTicks, smoothPath, type Point } from '../../lib/chart';
import { useScrub, useWidth } from './useChart';

/**
 * Balance over time: one gold line with a soft wash under it. Slide along it to read any day.
 * With `axis` it gets gridlines, amounts and dates; without, it is a quiet backdrop line.
 */
export function TrendChart({
  values,
  height,
  label,
  axis,
  ready = true,
  still = false,
  onScrub,
  resetAfter,
  className = '',
}: {
  values: number[];
  height: number;
  /** What the chart shows, for screen readers. */
  label: string;
  axis?: { formatY: (v: number) => string; xLabels: string[] };
  ready?: boolean;
  /** Show the line at once, without drawing it in. */
  still?: boolean;
  onScrub?: (i: number | null) => void;
  resetAfter?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const [ref, W] = useWidth<HTMLDivElement>();
  const seen = useInView(ref, { once: true, amount: 0.4 });
  const reduce = useReducedMotion();
  const instant = still || !!reduce;
  const play = ready && seen;
  const box = axis ? { l: 46, r: 14, t: 10, b: 24 } : { l: 0, r: 22, t: 12, b: 6 };
  const x0 = box.l;
  const x1 = Math.max(x0 + 1, W - box.r);
  const y0 = box.t;
  const y1 = height - box.b;

  const { pts, line, area, ticks, y } = useMemo(() => {
    let min = Math.min(...values);
    let max = Math.max(...values);
    const ticks = axis ? niceTicks(min, max, 4) : [];
    if (axis) {
      min = ticks[0];
      max = ticks[ticks.length - 1];
    }
    const span = max - min || 1;
    const y = (v: number) => y1 - ((v - min) / span) * (y1 - y0);
    const pts = values.map((v, i): Point => [x0 + (i / Math.max(1, values.length - 1)) * (x1 - x0), max === min ? (y0 + y1) / 2 : y(v)]);
    const line = smoothPath(pts);
    const last = pts[pts.length - 1];
    return { pts, line, area: last ? `${line}L${last[0]},${height}L${x0},${height}Z` : '', ticks, y };
  }, [values, axis, x0, x1, y0, y1, height]);

  const { at, bind } = useScrub({ count: values.length, toIndex: (x) => nearestIndex(x, x0, x1, values.length), onChange: onScrub, resetAfter });

  const every = axis ? Math.max(1, Math.ceil(axis.xLabels.length / Math.max(2, Math.floor((x1 - x0) / 62)))) : 1;
  const mark = at !== null ? pts[at] : pts[pts.length - 1];

  return (
    <div ref={ref} role="img" aria-label={label} tabIndex={0} className={`relative touch-pan-y select-none outline-offset-[-2px] ${className}`} style={{ height }} {...bind}>
      {W > 0 && values.length > 1 && (
        <svg width={W} height={height} className="block overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: 'var(--gold)', stopOpacity: axis ? 0.2 : 0.3 }} />
              <stop offset="100%" style={{ stopColor: 'var(--gold)', stopOpacity: 0 }} />
            </linearGradient>
            <linearGradient id={`${id}m`} gradientUnits="userSpaceOnUse" x1={x0} y1="0" x2={x1} y2="0">
              <stop offset="72%" stopColor="#fff" />
              <stop offset="100%" stopColor="#000" />
            </linearGradient>
            <mask id={`${id}k`} maskUnits="userSpaceOnUse" x={x0} y={0} width={x1 - x0} height={height}>
              <rect x={x0} y={0} width={x1 - x0} height={height} fill={`url(#${id}m)`} />
            </mask>
            <linearGradient id={`${id}s`} gradientUnits="userSpaceOnUse" x1={x0} y1="0" x2={x1} y2="0">
              <stop offset="0%" style={{ stopColor: 'var(--gold)', stopOpacity: axis ? 0.75 : 0.25 }} />
              <stop offset="55%" style={{ stopColor: 'var(--gold)', stopOpacity: 1 }} />
              <stop offset="100%" style={{ stopColor: 'var(--gold)', stopOpacity: 1 }} />
            </linearGradient>
          </defs>
          {axis &&
            ticks.map((t) => (
              <g key={t}>
                <line x1={x0} x2={x1} y1={y(t)} y2={y(t)} stroke="var(--border)" />
                <text x={x0 - 8} y={y(t)} dy="0.34em" textAnchor="end" className="tnum fill-text-3 text-[11px]">
                  {axis.formatY(t)}
                </text>
              </g>
            ))}
          {axis?.xLabels.map((l, i) =>
            i % every === 0 && (i === 0 || pts[i][0] < x1 - 18) ? (
              <text key={i} x={pts[i][0]} y={height - 6} textAnchor={i === 0 ? 'start' : 'middle'} className="fill-text-3 text-[11px]">
                {l}
              </text>
            ) : null,
          )}
          <motion.g
            initial={instant ? false : { clipPath: 'inset(-20% 100% -20% 0%)' }}
            animate={instant || play ? { clipPath: 'inset(-20% -10% -20% 0%)' } : undefined}
            transition={{ duration: 1.1, ease: [0.3, 0, 0.1, 1] }}
          >
            {/* Invisible box, so the clip above is measured on the whole plot. */}
            <rect x={x0} y={0} width={x1 - x0} height={height} fill="transparent" />
            <g mask={`url(#${id}k)`}>
              <motion.path fill={`url(#${id}f)`} initial={false} animate={{ d: area }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }} />
            </g>
            <motion.path
              fill="none"
              stroke={`url(#${id}s)`}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={false}
              animate={{ d: line }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            />
          </motion.g>
          {at !== null && <line x1={mark[0]} x2={mark[0]} y1={0} y2={axis ? y1 : height} stroke="var(--border-strong)" />}
          <motion.g initial={instant ? false : { opacity: 0 }} animate={{ opacity: instant || play ? 1 : 0 }} transition={{ delay: 0.85, duration: 0.25 }}>
            <circle cx={mark[0]} cy={mark[1]} r={9} fill="var(--gold)" opacity={0.2} />
            <circle cx={mark[0]} cy={mark[1]} r={4.5} fill="var(--gold)" stroke="var(--surface)" strokeWidth={2} />
          </motion.g>
        </svg>
      )}
    </div>
  );
}
