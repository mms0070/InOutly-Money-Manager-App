import { flushSync } from 'react-dom';
import { useSettings } from '../state/settings';
import type { ThemeSetting } from '../db/types';

/** Changes the theme, with the new colours spreading out from the spot that was tapped. */
export function switchTheme(next: ThemeSetting, at?: { x: number; y: number }): void {
  const apply = () => useSettings.getState().set('theme', next);
  const root = document.documentElement;
  const resolved = next === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : next;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm || resolved === root.dataset.theme || !('startViewTransition' in document)) {
    apply();
    return;
  }
  const x = at?.x || window.innerWidth / 2;
  const y = at?.y || window.innerHeight / 2;
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const change = document.startViewTransition(() => flushSync(apply));
  change.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
        { duration: 480, easing: 'cubic-bezier(0.3, 0, 0.1, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    })
    // Skipped, e.g. when the app is in the background: the theme has changed all the same.
    .catch(() => undefined);
}
