import { motion, type HTMLMotionProps } from 'motion/react';
import type { ReactNode } from 'react';
import { press } from '../../lib/motion';

type Variant = 'gold' | 'solid' | 'ghost' | 'outline' | 'danger';

const VARIANTS: Record<Variant, string> = {
  gold: 'gold-fill shadow-[0_10px_30px_-12px_rgba(226,194,125,0.55)]',
  solid: 'bg-surface-3 text-text',
  ghost: 'bg-transparent text-text-2 hover:bg-surface-2',
  outline: 'bg-transparent text-text hairline',
  danger: 'bg-out-soft text-out',
};

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant;
  size?: 'md' | 'lg' | 'sm';
  icon?: ReactNode;
  children?: ReactNode;
  block?: boolean;
}

export function Button({ variant = 'solid', size = 'md', icon, children, block, className = '', disabled, ...rest }: ButtonProps) {
  const sizes = { sm: 'h-9 px-3.5 text-[13px] rounded-xl gap-1.5', md: 'h-12 px-5 text-[15px] rounded-2xl gap-2', lg: 'h-14 px-6 text-base rounded-2xl gap-2' };
  return (
    <motion.button
      type="button"
      whileTap={disabled ? undefined : press}
      disabled={disabled}
      className={`inline-flex select-none items-center justify-center font-semibold tracking-[-0.01em] transition-[opacity,background-color] duration-150 disabled:opacity-45 ${sizes[size]} ${VARIANTS[variant]} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </motion.button>
  );
}

export function IconButton({
  label,
  children,
  className = '',
  ...rest
}: Omit<HTMLMotionProps<'button'>, 'children'> & { label: string; children: ReactNode }) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      whileTap={{ scale: 0.9 }}
      className={`grid size-11 place-items-center rounded-full text-text-2 transition-colors hover:bg-surface-2 hover:text-text ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
