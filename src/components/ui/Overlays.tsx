import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useToasts } from '../../state/toast';
import { useBackHandler } from '../../state/backStack';
import { spring, fade, fadeOut } from '../../lib/motion';
import { Button } from './Button';
import { MiniCoin } from '../coin/MiniCoin';

/** Snackbars shown above the bottom navigation. Announced politely to screen readers. */
export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+106px)] z-[70] flex flex-col items-center gap-2 px-4">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: spring.pop }}
            exit={{ opacity: 0, y: 8, transition: fadeOut }}
            className={`toast pointer-events-auto flex w-full max-w-[440px] items-center gap-3 rounded-[20px] py-2.5 pr-2 ${t.coin ? 'pl-2.5' : 'pl-4'}`}
          >
            {t.coin && <MiniCoin moment={t.coin} />}
            {t.tone === 'success' && <CheckCircle size={22} weight="fill" className="shrink-0 text-in" aria-hidden />}
            {t.tone === 'error' && <WarningCircle size={22} weight="fill" className="shrink-0 text-out" aria-hidden />}
            <p className="min-w-0 flex-1 py-1 text-[14.5px] font-medium leading-snug text-text">
              {t.message}
              {t.detail && <span className="tnum block truncate text-[13px] font-normal text-text-3">{t.detail}</span>}
            </p>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action!.run();
                  dismiss(t.id);
                }}
                className="h-11 rounded-xl px-4 text-[14.5px] font-semibold text-gold hover:bg-gold-soft"
              >
                {t.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export interface ConfirmOptions {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** If set, the user must type this word to enable the confirm button. */
  typeToConfirm?: string;
}

/** Centered confirmation dialog for destructive or important actions. */
export function ConfirmDialog({
  open,
  options,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  options: ConfirmOptions | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useBackHandler(open, onCancel);
  const titleId = useId();
  const [typed, setTyped] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) {
      setTyped('');
      window.setTimeout(() => cancelRef.current?.focus(), 40);
    }
  }, [open]);
  const blocked = !!options?.typeToConfirm && typed.trim().toUpperCase() !== options.typeToConfirm.toUpperCase();
  return (
    <AnimatePresence>
      {open && options && (
        <div className="fixed inset-0 z-[80] grid place-items-center p-6">
          <motion.div
            className="absolute inset-0 bg-[var(--scrim)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: fade }}
            exit={{ opacity: 0, transition: fadeOut }}
            onClick={onCancel}
          />
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="sheet relative w-full max-w-[360px] rounded-[26px] p-6"
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: spring.pop }}
            exit={{ opacity: 0, scale: 0.97, transition: fadeOut }}
          >
            <h2 id={titleId} className="font-serif text-[22px] font-semibold text-text">
              {options.title}
            </h2>
            {options.body && <div className="mt-2 text-[15px] leading-relaxed text-text-2">{options.body}</div>}
            {options.typeToConfirm && (
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={`Type ${options.typeToConfirm}`}
                aria-label={`Type ${options.typeToConfirm} to confirm`}
                className="mt-4 h-12 w-full rounded-2xl bg-surface-2 px-4 text-[16px] outline-none hairline focus:shadow-[inset_0_0_0_1.5px_var(--gold)]"
              />
            )}
            <div className="mt-6 flex gap-2.5">
              <Button ref={cancelRef} variant="solid" className="flex-1" onClick={onCancel}>
                Cancel
              </Button>
              <Button variant={options.danger ? 'danger' : 'gold'} className="flex-[1.5] min-[360px]:whitespace-nowrap" disabled={blocked} onClick={onConfirm}>
                {options.confirmLabel}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/** Hook: `const [confirm, dialog] = useConfirm()` then `if (await confirm({...}))`. */
export function useConfirm(): [(o: ConfirmOptions) => Promise<boolean>, ReactNode] {
  const [state, setState] = useState<{ o: ConfirmOptions; resolve: (v: boolean) => void } | null>(null);
  const ask = (o: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ o, resolve }));
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  const dialog = <ConfirmDialog open={!!state} options={state?.o ?? null} onCancel={() => close(false)} onConfirm={() => close(true)} />;
  return [ask, dialog];
}
