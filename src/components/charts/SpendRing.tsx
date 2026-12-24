import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform, type MotionValue } from 'motion/react';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { ringArcs, ringSegment, type Arc } from '../../lib/chart';

export interface Slice {
  id: string;
  value: number;
  color: string;
  label: string;
}

const C = 120;
const INNER = 82;
const OUTER = 108;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Where the money went, as a ring. Slices sweep in, then slide to their new size when the period
 * changes. Tapping one brings it forward and the middle shows its figures.
 */
export function SpendRing({ slices, selected, onSelect, label, children }: { slices: Slice[]; selected: string | null; onSelect: (id: string | null) => void; label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { once: true, amount: 0.4 });
  const reduce = useReducedMotion();
  const progress = useMotionValue(0);
  const shown = useRef(new Map<string, Arc>());
  const target = useMemo(() => {
    const arcs = ringArcs(slices.map((s) => s.value));
    return new Map(slices.map((s, i) => [s.id, arcs[i]]));
  }, [slices]);

  const from = useMemo(() => {
    // Start from what is on screen now (or from nothing, at 12 o'clock).
    const start = new Map<string, Arc>();
    for (const [id, arc] of target) start.set(id, shown.current.get(id) ?? (shown.current.size ? { start: arc.start, end: arc.start } : { start: 0, end: 0 }));
    return start;
  }, [target]);

  useEffect(() => {
    if (!seen) return;
    if (reduce) {
      progress.jump(1);
      shown.current = target;
      return;
    }
    progress.jump(0);
    const c = animate(progress, 1, { duration: shown.current.size ? 0.55 : 0.95, ease: [0.22, 1, 0.36, 1] });
    return () => {
      // Remember where each slice got to, so a quick change continues from there.
      const t = progress.get();
      const now = new Map<string, Arc>();
      for (const [id, to] of target) {
        const f = from.get(id) ?? to;
        now.set(id, { start: mix(f.start, to.start, t), end: mix(f.end, to.end, t) });
      }
      shown.current = now;
      c.stop();
    };
  }, [target, from, progress, seen, reduce]);

  return (
    <div ref={box} className="relative mx-auto aspect-square w-full max-w-[248px]" role="group" aria-label={label}>
      <svg viewBox="0 0 240 240" className="block size-full overflow-visible" aria-hidden>
        <circle cx={C} cy={C} r={(INNER + OUTER) / 2} fill="none" stroke="var(--surface-2)" strokeWidth={OUTER - INNER} opacity={0.5} />
        {slices.map((s) => (
          <Segment key={s.id} color={s.color} from={from.get(s.id)!} to={target.get(s.id)!} progress={progress} state={selected === null ? 'idle' : selected === s.id ? 'on' : 'off'} onTap={() => onSelect(selected === s.id ? null : s.id)} />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-[17%] grid place-items-center text-center">{children}</div>
    </div>
  );
}

function Segment({ color, from, to, progress, state, onTap }: { color: string; from: Arc; to: Arc; progress: MotionValue<number>; state: 'idle' | 'on' | 'off'; onTap: () => void }) {
  const d = useTransform(progress, (t) => ringSegment(C, INNER, OUTER, { start: mix(from.start, to.start, t), end: mix(from.end, to.end, t) }, 2.5, 4));
  return (
    <motion.path
      d={d}
      fill={color}
      fillRule="evenodd"
      onClick={onTap}
      className="cursor-pointer"
      initial={false}
      animate={{ opacity: state === 'off' ? 0.28 : 1, scale: state === 'on' ? 1.055 : 1 }}
      transition={{ type: 'spring', damping: 22, stiffness: 420 }}
      style={{ transformBox: 'view-box', originX: '50%', originY: '50%' }}
    />
  );
}
