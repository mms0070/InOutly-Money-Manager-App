import type { Transition } from 'motion/react';

/** Shared motion tokens — one rhythm across the whole app. */
export const spring = {
  sheet: { type: 'spring', damping: 36, stiffness: 420, mass: 0.9 } satisfies Transition,
  screen: { type: 'spring', damping: 34, stiffness: 360, mass: 0.9 } satisfies Transition,
  pop: { type: 'spring', damping: 22, stiffness: 520 } satisfies Transition,
  soft: { type: 'spring', damping: 30, stiffness: 260 } satisfies Transition,
} as const;

export const fade = { duration: 0.18, ease: [0.2, 0, 0, 1] } satisfies Transition;
export const fadeOut = { duration: 0.12, ease: [0.4, 0, 1, 1] } satisfies Transition;

export const press = { scale: 0.97 };
