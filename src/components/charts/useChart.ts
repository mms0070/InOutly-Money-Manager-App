import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { tick } from '../../lib/feedback';

/** Width of an element in px, kept up to date, so charts are drawn at their real size. */
export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** Finger travel in px before a touch counts as sliding along the chart. */
const SLIDE = 6;
/** Resting the finger this long also starts a reading. */
const HOLD = 180;

/**
 * Reading a chart with a finger, mouse or arrow keys. Sliding sideways, tapping or resting a
 * finger picks the nearest point (with a light tick); swiping up or down scrolls the page and
 * leaves the figures alone.
 */
export function useScrub({
  count,
  toIndex,
  onChange,
  resetAfter = 1600,
}: {
  count: number;
  /** Pointer x inside the element → point index. */
  toIndex: (x: number) => number;
  onChange?: (i: number | null) => void;
  /** How long the reading stays after letting go. */
  resetAfter?: number;
}) {
  const [at, setAt] = useState<number | null>(null);
  const current = useRef<number | null>(null);
  const timer = useRef(0);
  const change = useRef(onChange);
  change.current = onChange;

  const set = useCallback((i: number | null) => {
    window.clearTimeout(timer.current);
    if (current.current === i) return;
    current.current = i;
    setAt(i);
    change.current?.(i);
    if (i !== null) tick();
  }, []);
  const later = useCallback(
    (ms: number) => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => set(null), ms);
    },
    [set],
  );
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // The data changed under the reading: drop it.
  useEffect(() => set(null), [count, set]);

  const read = (el: Element, x: number) => set(toIndex(x - el.getBoundingClientRect().left));
  const touch = useRef<{ x: number; y: number; reading: boolean; hold: number } | null>(null);
  const endTouch = () => {
    const t = touch.current;
    if (t) window.clearTimeout(t.hold);
    touch.current = null;
    return t;
  };
  useEffect(() => () => window.clearTimeout(touch.current?.hold), []);
  return {
    at: at !== null && at < count ? at : null,
    bind: {
      onPointerDown: (e: PointerEvent) => {
        const el = e.currentTarget;
        const x = e.clientX;
        if (e.pointerType === 'mouse') {
          read(el, x);
          return;
        }
        endTouch();
        const start = { x, y: e.clientY, reading: false, hold: 0 };
        start.hold = window.setTimeout(() => {
          start.reading = true;
          read(el, x);
        }, HOLD);
        touch.current = start;
      },
      onPointerMove: (e: PointerEvent) => {
        const t = touch.current;
        if (e.pointerType !== 'mouse') {
          if (!t) return;
          const dx = Math.abs(e.clientX - t.x);
          if (!t.reading && dx > SLIDE && dx > Math.abs(e.clientY - t.y)) {
            window.clearTimeout(t.hold);
            t.reading = true;
          }
          if (!t.reading) return;
        }
        read(e.currentTarget, e.clientX);
      },
      onPointerUp: (e: PointerEvent) => {
        const t = endTouch();
        if (!t) return;
        // A tap reads one point, and stays a little longer than a slide.
        if (!t.reading) read(e.currentTarget, e.clientX);
        later(t.reading ? resetAfter : Math.max(resetAfter, 1600));
      },
      onPointerCancel: () => {
        endTouch();
        set(null);
      },
      onPointerLeave: (e: PointerEvent) => {
        if (e.pointerType === 'mouse') set(null);
      },
      onBlur: () => set(null),
      onKeyDown: (e: KeyboardEvent) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) {
          if (e.key === 'Escape') set(null);
          return;
        }
        e.preventDefault();
        const from = current.current ?? (step > 0 ? -1 : count);
        set(Math.max(0, Math.min(count - 1, from + step)));
      },
    },
  };
}
