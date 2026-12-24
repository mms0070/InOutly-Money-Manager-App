import { useReducedMotion } from 'motion/react';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type PointerEvent } from 'react';
import coinDark from '../../assets/coin-dark.webp';
import coinLight from '../../assets/coin-light.webp';
import { useTheme } from '../../state/theme';
import { feedback } from '../../lib/feedback';
import { onTilt } from '../../lib/tilt';
import type { CoinHandle, CoinMove } from '../../three/coinStage';

export interface CoinRef {
  play: (move: CoinMove) => void;
}

/**
 * The InOutly coin. A still image shows at once; the real 3D coin loads quietly afterwards and
 * takes over in the same pose. Phones without 3D support, or with animations turned off, simply
 * keep the image. Decorative, so it is hidden from screen readers.
 */
export const Coin = forwardRef<
  CoinRef,
  {
    size: number;
    /** Load the 3D coin once this is true. */
    ready?: boolean;
    /** Wait before loading 3D, so it never competes with the screen appearing. */
    delay?: number;
    /** Drag to turn, tap to spin, and lean with the phone. */
    interactive?: boolean;
    /** Move to play as soon as the 3D coin is up. */
    entrance?: CoinMove;
    /** Something lies over the coin: it pauses, and a move asked for meanwhile plays once it can be seen. */
    covered?: boolean;
    className?: string;
  }
>(function Coin({ size, ready = true, delay = 700, interactive = false, entrance = 'spin', covered = false, className = '' }, ref) {
  const theme = useTheme((s) => s.resolved);
  const reduce = useReducedMotion();
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<CoinHandle | null>(null);
  const [live, setLive] = useState(false);
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const coveredRef = useRef(covered);
  coveredRef.current = covered;
  const waiting = useRef<CoinMove | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      play: (m) => {
        if (coveredRef.current) waiting.current = m;
        else handle.current?.play(m);
      },
    }),
    [],
  );

  useEffect(() => {
    if (reduce || !ready) return;
    let gone = false;
    let untilt: (() => void) | undefined;
    const load = async () => {
      if (gone || !host.current) return;
      try {
        const { mountCoin } = await import('../../three/coinStage');
        if (gone || !host.current) return;
        const h = await mountCoin(host.current, { theme: themeRef.current, onReady: () => setLive(true), onFail: () => setLive(false) });
        if (gone) {
          h?.release();
          return;
        }
        handle.current = h;
        h?.cover(coveredRef.current);
        h?.play(entrance);
        if (interactive) untilt = onTilt((x, y) => !dragging.current && h?.lean(y * 0.3, x * 0.5));
      } catch {
        // No 3D: the still image stays.
      }
    };
    const t = window.setTimeout(() => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(() => void load(), { timeout: 1200 });
      else void load();
    }, delay);
    return () => {
      gone = true;
      window.clearTimeout(t);
      untilt?.();
      handle.current?.release();
      handle.current = null;
      setLive(false);
    };
  }, [reduce, ready, delay, entrance, interactive]);

  useEffect(() => handle.current?.setTheme(theme), [theme]);

  useEffect(() => {
    handle.current?.cover(covered);
    const move = waiting.current;
    if (covered || !move) return;
    waiting.current = null;
    // Once the sheet has slid away.
    const t = window.setTimeout(() => handle.current?.play(move), 230);
    return () => window.clearTimeout(t);
  }, [covered]);

  // Turning the coin with a finger. Vertical swipes still scroll the page.
  const dragging = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const clamp = (v: number) => Math.max(-1.3, Math.min(1.3, v));
  const drag = interactive
    ? {
        onPointerDown: (e: PointerEvent) => {
          dragging.current = { x: e.clientX, y: e.clientY, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        },
        onPointerMove: (e: PointerEvent) => {
          const d = dragging.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (Math.hypot(dx, dy) > 6) d.moved = true;
          if (d.moved) handle.current?.lean(clamp(dy * 0.012), clamp(dx * 0.016));
        },
        onPointerUp: () => {
          if (dragging.current && !dragging.current.moved && handle.current) {
            feedback('tap');
            handle.current.play('spin');
          }
          dragging.current = null;
          handle.current?.lean(0, 0);
        },
        onPointerCancel: () => {
          dragging.current = null;
          handle.current?.lean(0, 0);
        },
      }
    : {};

  return (
    <div aria-hidden className={`relative shrink-0 select-none ${interactive ? 'touch-pan-y' : 'pointer-events-none'} ${className}`} style={{ width: size, height: size }} {...drag}>
      <img
        src={theme === 'light' ? coinLight : coinDark}
        alt=""
        draggable={false}
        className="absolute inset-0 size-full transition-opacity duration-150"
        style={{ opacity: live ? 0 : 1 }}
      />
      <div ref={host} className="absolute inset-0" />
    </div>
  );
});
