import { motion, useReducedMotion } from 'motion/react';
import { useId, useMemo } from 'react';

/**
 * Lightweight balance trend line (no chart library) for the Home hero card.
 * Smooth curve with a soft gold fill; draws itself in on first render.
 */
export function Sparkline({ values, height = 84, className = '' }: { values: number[]; height?: number; className?: string }) {
  const id = useId();
  const reduce = useReducedMotion();
  const { line, area } = useMemo(() => {
    const W = 300;
    const H = height;
    const pad = 8;
    if (values.length < 2) return { line: '', area: '' };
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => [(i / (values.length - 1)) * W, pad + (1 - (v - min) / span) * (H - pad * 2)] as const);
    // Catmull-Rom → cubic Bézier for a smooth, overshoot-free curve.
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = Math.min(H - pad, Math.max(pad, p1[1] + (p2[1] - p0[1]) / 6));
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = Math.min(H - pad, Math.max(pad, p2[1] - (p3[1] - p1[1]) / 6));
      d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
    }
    return { line: d, area: `${d} L${W},${H} L0,${H} Z` };
  }, [values, height]);

  if (!line) return null;
  return (
    <svg viewBox={`0 0 300 ${height}`} preserveAspectRatio="none" className={`block w-full ${className}`} style={{ height }} aria-hidden>
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: 'var(--gold)', stopOpacity: 0.32 }} />
          <stop offset="100%" style={{ stopColor: 'var(--gold)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <motion.path d={area} fill={`url(#${id}-fill)`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.3 }} />
      <motion.path
        d={line}
        fill="none"
        style={{ stroke: 'var(--gold)' }}
        strokeWidth={2}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        initial={reduce ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}
