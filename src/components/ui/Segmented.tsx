import { motion } from 'motion/react';
import { useId, type ReactNode } from 'react';
import { spring } from '../../lib/motion';

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Optional colour for the active pill text. */
  tone?: 'in' | 'out' | 'transfer' | 'gold';
}

const TONE: Record<string, string> = {
  in: 'text-in',
  out: 'text-out',
  transfer: 'text-transfer',
  gold: 'text-gold',
};

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = 'md',
  className = '',
}: {
  value: T;
  options: SegmentOption<T>[];
  onChange: (v: T) => void;
  label: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const id = useId();
  return (
    <div role="tablist" aria-label={label} className={`flex rounded-2xl bg-surface-2 p-1 hairline ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`relative flex-1 rounded-xl font-semibold transition-colors ${size === 'sm' ? 'h-9 text-[13px]' : 'h-11 text-[14px]'} ${
              active ? (o.tone ? TONE[o.tone] : 'text-text') : 'text-text-3 hover:text-text-2'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-xl bg-surface-3 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.5)]"
                transition={spring.pop}
              />
            )}
            <span className="relative z-10 inline-flex items-center justify-center gap-1.5">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
