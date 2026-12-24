/**
 * How far the phone is tilted from the way it is being held, from -1 to 1 on each axis.
 * The resting position follows the hand slowly, so light and coin always settle back.
 */
type Listener = (x: number, y: number) => void;

const listeners = new Set<Listener>();
let baseX: number | null = null;
let baseY: number | null = null;
let sentX = 0;
let sentY = 0;

const RANGE = 20;
const FOLLOW = 0.015;
/** Smallest change worth passing on (about 0.7°). A hand always shakes a little; ignoring it saves battery. */
const DEAD = 0.035;
const clamp = (v: number) => Math.max(-1, Math.min(1, v));

function onOrientation(e: DeviceOrientationEvent) {
  if (e.gamma === null || e.beta === null) return;
  // Near vertical, gamma jumps from +90° to -90°; skip those samples.
  if (baseX !== null && Math.abs(e.gamma - baseX) > 60) {
    baseX = e.gamma;
    return;
  }
  baseX = baseX === null ? e.gamma : baseX + (e.gamma - baseX) * FOLLOW;
  baseY = baseY === null ? e.beta : baseY + (e.beta - baseY) * FOLLOW;
  const x = clamp((e.gamma - baseX) / RANGE);
  const y = clamp((e.beta - baseY) / RANGE);
  if (Math.abs(x - sentX) < DEAD && Math.abs(y - sentY) < DEAD) return;
  sentX = x;
  sentY = y;
  for (const fn of listeners) fn(x, y);
}

/** Calls `fn` while the phone moves. Returns a function that stops listening. */
export function onTilt(fn: Listener): () => void {
  if (listeners.size === 0) {
    baseX = baseY = null;
    sentX = sentY = 0;
    window.addEventListener('deviceorientation', onOrientation);
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) window.removeEventListener('deviceorientation', onOrientation);
  };
}
