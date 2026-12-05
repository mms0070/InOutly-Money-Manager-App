import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from '@phosphor-icons/react';
import { spring, fade, fadeOut } from '../../lib/motion';
import { useBackHandler } from '../../state/backStack';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  /** Right side of the header. */
  actions?: ReactNode;
  children: ReactNode;
  /** 'auto' grows with content; 'full' takes nearly the whole screen. */
  size?: 'auto' | 'full';
  /** Disable swipe-to-dismiss (e.g. while a form has unsaved input). */
  dismissible?: boolean;
  footer?: ReactNode;
  tint?: string;
}

/**
 * Bottom sheet: slides up, frosted glass, swipe down or press Back/Escape to close.
 * Focus moves into the sheet on open and returns to the trigger on close.
 */
export function Sheet({ open, onClose, title, actions, children, size = 'auto', dismissible = true, footer, tint }: SheetProps) {
  useBackHandler(open, onClose);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const drag = useDragControls();

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement as HTMLElement;
    const t = window.setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
      returnFocus.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (dismissible && (info.offset.y > 110 || info.velocity.y > 600)) onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div
            className="absolute inset-0 bg-[var(--scrim)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: fade }}
            exit={{ opacity: 0, transition: fadeOut }}
            onClick={() => dismissible && onClose()}
            aria-hidden
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            className={`glass relative flex w-full max-w-[480px] flex-col rounded-t-[var(--radius-sheet)] shadow-[var(--shadow)] outline-none hairline ${
              size === 'full' ? 'h-[92dvh]' : 'max-h-[92dvh]'
            }`}
            style={tint ? { backgroundImage: `linear-gradient(to bottom, ${tint}, transparent 160px)` } : undefined}
            initial={{ y: '100%' }}
            animate={{ y: 0, transition: spring.sheet }}
            exit={{ y: '100%', transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            <div
              className="flex shrink-0 cursor-grab touch-none flex-col items-center pt-2.5 active:cursor-grabbing"
              onPointerDown={(e) => drag.start(e)}
            >
              <div className="h-1.5 w-10 rounded-full bg-[var(--border-strong)]" />
            </div>
            {(title || actions) && (
              <div className="flex shrink-0 items-center gap-2 px-5 pb-2 pt-2" onPointerDown={(e) => drag.start(e)}>
                <h2 id={titleId} className="flex-1 font-serif text-[22px] font-semibold tracking-[-0.01em] text-text">
                  {title}
                </h2>
                {actions}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="grid size-10 place-items-center rounded-full bg-surface-2 text-text-2 transition-colors hover:text-text"
                >
                  <X size={18} weight="bold" />
                </button>
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
            {footer && <div className="safe-bottom shrink-0 border-t border-border px-5 pb-4 pt-3">{footer}</div>}
            {!footer && <div className="safe-bottom shrink-0" />}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
