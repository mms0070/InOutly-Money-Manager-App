import { useEffect, useRef } from 'react';

/**
 * Hardware/browser back-button support for overlays (sheets, dialogs, pushed screens).
 *
 * Every open overlay pushes one history entry and registers a close handler.
 * Pressing Back closes the top-most overlay. Closing overlays from the UI removes
 * the same number of history entries again (batched into one `history.go(-n)`,
 * since several overlays can close in the same tick). Capacitor's Android back
 * button maps onto the same browser history.
 */

interface Handler {
  id: number;
  close: () => void;
}

const handlers: Handler[] = [];
let counter = 0;
let ignorePops = 0;
let pendingBack = 0;
let flushScheduled = false;

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ignorePops > 0) {
      ignorePops--;
      return;
    }
    handlers.pop()?.close();
  });
}

function scheduleBack() {
  pendingBack++;
  if (flushScheduled) return;
  flushScheduled = true;
  queueMicrotask(() => {
    flushScheduled = false;
    const n = pendingBack;
    pendingBack = 0;
    if (n > 0) {
      ignorePops++;
      window.history.go(-n);
    }
  });
}

/** Number of open overlays (sheets, dialogs, pushed screens). */
export function overlayCount(): number {
  return handlers.length;
}

export function useBackHandler(open: boolean, close: () => void): void {
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    if (!open) return;
    const id = ++counter;
    handlers.push({ id, close: () => closeRef.current() });
    window.history.pushState({ inoutly: id }, '');
    return () => {
      const idx = handlers.findIndex((h) => h.id === id);
      if (idx >= 0) {
        // Closed from the UI: drop the history entry we added.
        handlers.splice(idx, 1);
        scheduleBack();
      }
    };
  }, [open]);
}
