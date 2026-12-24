import type { CSSProperties } from 'react';
import { textEms } from '../../lib/digits';
import { useFmt } from '../../state/settings';
import type { Category } from '../../db/types';
import { iconFor } from '../../lib/icons';

/** A figure that shrinks to fit the nearest `@container` instead of being cut off. */
export function FitFigure({ text, max, className = '' }: { text: string; max: number; className?: string }) {
  return (
    <span className={`tnum block whitespace-nowrap ${className}`} style={{ fontSize: `min(${max}px, calc(100cqw / ${textEms(text).toFixed(2)}))` }}>
      {text}
    </span>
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
      className={`tint grid shrink-0 place-items-center ${className}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.34), '--tint': color } as CSSProperties}
      aria-hidden
    >
      <Icon size={Math.round(size * 0.5)} weight="duotone" />
    </span>
  );
}

export function CategoryIcon({ category, size = 40 }: { category?: Category; size?: number }) {
  return <TintIcon icon={category?.icon ?? 'other'} color={category?.color ?? '#9A9488'} size={size} />;
}
