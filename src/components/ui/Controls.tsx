import { motion } from 'motion/react';
import { CaretRight } from '@phosphor-icons/react';
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { spring } from '../../lib/motion';
import { feedback } from '../../lib/feedback';
import { Engraving } from './Engraving';

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        feedback('toggle');
        onChange(!checked);
      }}
      className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors duration-200 after:absolute after:inset-x-0 after:-inset-y-[9px] ${checked ? 'bg-gold' : 'bg-surface-3'}`}
    >
      <motion.span
        className="absolute left-[3px] top-[3px] size-6 rounded-full bg-white shadow-md"
        initial={false}
        animate={{ x: checked ? 22 : 0 }}
        transition={spring.pop}
      />
    </button>
  );
}

export function Field({
  label,
  hint,
  error,
  className = '',
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-text-2">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint || error ? `${id}-d` : undefined}
        aria-invalid={!!error}
        className="h-12 w-full rounded-2xl bg-surface-2 px-4 text-[16px] text-text outline-none transition-shadow placeholder:text-text-3 hairline focus:shadow-[inset_0_0_0_1.5px_var(--gold)]"
        {...rest}
      />
      {(hint || error) && (
        <p id={`${id}-d`} role={error ? 'alert' : undefined} className={`mt-1.5 text-[13px] ${error ? 'text-out' : 'text-text-3'}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

/** A tappable settings/menu row. */
export function ListRow({
  icon,
  title,
  subtitle,
  right,
  onClick,
  danger,
  chevron = true,
}: {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  chevron?: boolean;
}) {
  const Comp = onClick ? motion.button : motion.div;
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      whileTap={onClick ? { scale: 0.985 } : undefined}
      className={`flex min-h-[60px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors ${onClick ? 'hover:bg-surface-2' : ''}`}
    >
      {icon && (
        <span className={`grid size-10 shrink-0 place-items-center rounded-2xl ${danger ? 'bg-out-soft text-out' : 'bg-gold-soft text-gold'}`}>{icon}</span>
      )}
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] font-medium ${danger ? 'text-out' : 'text-text'}`}>{title}</span>
        {subtitle && <span className="mt-0.5 block text-[13px] leading-snug text-text-3">{subtitle}</span>}
      </span>
      {right}
      {onClick && chevron && <CaretRight size={16} className="shrink-0 text-text-3" aria-hidden />}
    </Comp>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function SectionTitle({ children, action, className = 'mt-7' }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={`mb-2.5 flex items-center justify-between px-0.5 ${className}`}>
      <h2 className="font-serif text-[18px] font-semibold text-text">{children}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-8 py-14 text-center">
      <div className="relative mb-6 mt-3">
        <Engraving pattern="rosette" className="-inset-[52px]" />
        <div className="gold-disc relative grid size-[72px] place-items-center rounded-full">{icon}</div>
      </div>
      <p className="font-serif text-[20px] font-semibold text-text">{title}</p>
      {body && <p className="mt-1.5 max-w-[290px] text-[14.5px] leading-relaxed text-text-3">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
