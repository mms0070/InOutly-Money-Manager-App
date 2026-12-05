import { animate, useMotionValue, useReducedMotion, useTransform, motion } from 'motion/react';
import { useEffect } from 'react';
import { useFmt } from '../../state/settings';
import type { Category } from '../../db/types';
import { iconFor } from '../../lib/icons';

/** Count-up money figure for hero numbers. */
export function AnimatedMoney({ value, className = '', sign }: { value: number; className?: string; sign?: 'auto' | 'always' | 'never' }) {
  const fmt = useFmt();
  const reduce = useReducedMotion();
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => fmt.money(Math.round(v), sign));
  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1] });
    return () => controls.stop();
  }, [value, reduce, mv]);
  return (
    <motion.span className={`tnum ${className}`} aria-label={fmt.money(value, sign)}>
      {text}
    </motion.span>
  );
}

/** Coloured amount with an explicit sign, so colour is never the only signal. */
export function Amount({
  value,
  type,
  className = '',
  showSymbol = false,
}: {
  value: number;
  type: 'in' | 'out' | 'transfer' | 'neutral';
  className?: string;
  showSymbol?: boolean;
}) {
  const fmt = useFmt();
  const body = showSymbol ? fmt.money(Math.abs(value), 'never') : fmt.num(value);
  const sign = type === 'in' ? '+' : type === 'out' ? '−' : '';
  const color = type === 'in' ? 'text-in' : type === 'out' ? 'text-out' : type === 'transfer' ? 'text-transfer' : 'text-text';
  return (
    <span className={`tnum font-semibold ${color} ${className}`}>
      {sign && <span className="mr-0.5">{sign}</span>}
      {body}
    </span>
  );
}

export function TintIcon({
  icon,
  color,
  size = 40,
  className = '',
}: {
  icon: string;
  color: string;
  size?: number;
  className?: string;
}) {
  const Icon = iconFor(icon);
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-[14px] ${className}`}
      style={{ width: size, height: size, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
      aria-hidden
    >
      <Icon size={Math.round(size * 0.5)} weight="duotone" />
    </span>
  );
}

export function CategoryIcon({ category, size = 40 }: { category?: Category; size?: number }) {
  return <TintIcon icon={category?.icon ?? 'other'} color={category?.color ?? '#9A9488'} size={size} />;
}
