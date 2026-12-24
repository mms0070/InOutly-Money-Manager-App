import { createCoinScene, createRenderer, paintFace, type CoinScene, type CoinTheme } from './coinScene';
import { useIntro } from '../state/intro';
import type { WebGLRenderer } from 'three';

/**
 * Runs the 3D coin. One WebGL canvas exists for the whole app and moves between the places that
 * show the coin. It only draws while something is moving, and pauses when the coin is off screen,
 * covered by another screen or in the background, so it uses very little battery.
 */

export type CoinMove = 'in' | 'out' | 'transfer' | 'spin';

/** The pose shown by the still images in src/assets (coin-dark.webp, coin-light.webp). */
export const REST = { x: 0.2, y: -0.5 };

/** Free space around the coin, as a share of its box, so it can hop without being cut off. */
const PAD = 0.32;
const MAX_DPR = 2.5;
const TAU = Math.PI * 2;
const GLINT_EVERY = 9000;
const GLINT_TIME = 1.9;

const MOVES: Record<CoinMove, { color: string; glow: number }> = {
  in: { color: '#2fe08a', glow: 2.6 },
  out: { color: '#ff5a5a', glow: 2.4 },
  transfer: { color: '#6f9bff', glow: 2.4 },
  spin: { color: '#ffffff', glow: 0 },
};

class Spring {
  v = 0;
  constructor(
    public x: number,
    public to: number,
    private k: number,
    private c: number,
  ) {}
  step(dt: number) {
    this.v += (-this.k * (this.x - this.to) - this.c * this.v) * dt;
    this.x += this.v * dt;
  }
  get still() {
    return Math.abs(this.x - this.to) < 0.0008 && Math.abs(this.v) < 0.004;
  }
  settle() {
    this.x = this.to;
    this.v = 0;
  }
}

interface Host {
  el: HTMLElement;
  theme: CoinTheme;
  onReady: () => void;
  onFail: () => void;
  visible: boolean;
  /** Something lies over it, such as another screen or a sheet. */
  covered: boolean;
}

export interface CoinHandle {
  play(move: CoinMove): void;
  /** Lean the coin (radians), e.g. from phone tilt or a finger. */
  lean(x: number, y: number): void;
  /** Pause while something lies over the coin. */
  cover(on: boolean): void;
  setTheme(theme: CoinTheme): void;
  release(): void;
}

let renderer: WebGLRenderer | null = null;
let world: CoinScene | null = null;
let canvas: HTMLCanvasElement | null = null;
let failed = false;
let booting: Promise<void> | null = null;
let losses = 0;

const hosts: Host[] = [];
let running = false;
let last = 0;
let glintTimer = 0;
let glint = -1;

const rx = new Spring(REST.x, REST.x, 52, 9.5);
const ry = new Spring(REST.y, REST.y, 52, 9.5);
const leanX = new Spring(0, 0, 90, 16);
const leanY = new Spring(0, 0, 90, 16);
const hop = new Spring(0, 0, 70, 9);
const glow = new Spring(0, 0, 14, 7);
const springs = [rx, ry, leanX, leanY, hop, glow];
let glowColor = '#ffffff';

/** Frame times of the first animation; a phone that can't keep up goes back to the still image. */
let probe: number[] | null = [];

const top = () => hosts[hosts.length - 1];

/** Whether the coin can be seen right now. */
const showing = () => {
  const h = top();
  return !!h && h.visible && !h.covered && !document.hidden;
};

/** Canvas pixels for a coin box of `box` CSS pixels. */
const pixels = (box: number) => Math.max(1, Math.round(box * (1 + PAD * 2) * Math.min(window.devicePixelRatio || 1, MAX_DPR)));

/** Lets taps and scrolling through between two steps, and waits while the opening coin is flying to its place. */
async function breathe(): Promise<void> {
  await new Promise((r) => setTimeout(r));
  const flying = () => useIntro.getState().revealed && !useIntro.getState().landed;
  if (!flying()) return;
  await new Promise<void>((r) => {
    const off = useIntro.subscribe(() => {
      if (flying()) return;
      off();
      r();
    });
  });
}

/** Builds the coin in short steps, so the app never freezes on a slow phone. */
async function boot(theme: CoinTheme, box: number): Promise<void> {
  await document.fonts?.load('700 40px "Figtree Variable"').catch(() => undefined);
  const own = document.createElement('canvas');
  own.width = own.height = pixels(box);
  canvas = own;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:absolute;pointer-events:none;inset:${-PAD * 100}%;width:${100 + PAD * 200}%;height:${100 + PAD * 200}%;`;
  await breathe();
  renderer = createRenderer(own);
  await breathe();
  const engraving = paintFace(640);
  await breathe();
  world = createCoinScene(renderer, theme, engraving);
  world.camera.fov = (2 * Math.atan(Math.tan((world.camera.fov * Math.PI) / 360) * (1 + PAD * 2)) * 180) / Math.PI;
  world.camera.updateProjectionMatrix();
  own.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (canvas === own) lost();
  });
  await breathe();
  await renderer.compileAsync(world.scene, world.camera).catch(() => undefined);
  await breathe();
}

/** Gets the coin ready before it is needed, while there is time to spare. */
export async function prepareCoin(theme: CoinTheme, box: number): Promise<void> {
  if (failed || document.hidden) return;
  try {
    await (booting ??= boot(theme, box));
  } catch {
    fail();
  }
}

/** Takes the 3D coin down; the still images show instead. */
function teardown() {
  stop();
  window.clearTimeout(glintTimer);
  glint = -1;
  canvas?.remove();
  for (const h of hosts) h.onFail();
  world?.dispose();
  renderer?.dispose();
  world = null;
  renderer = null;
  canvas = null;
}

/** This phone can't run it: stay with the still images. */
function fail() {
  failed = true;
  teardown();
}

/** Android can take graphics memory back while the app is in the background. Build the coin again when it is next on screen. */
function lost() {
  teardown();
  booting = null;
  if (++losses > 3) failed = true;
  else window.setTimeout(() => void revive(), 600);
}

async function revive() {
  const h = top();
  if (!h || failed || renderer || document.hidden) return;
  try {
    await (booting ??= boot(h.theme, h.el.clientWidth));
  } catch {
    fail();
    return;
  }
  place();
  scheduleGlint();
}

function draw() {
  if (!renderer || !world) return;
  const c = world.coin;
  c.rotation.set(rx.x + leanX.x, ry.x + leanY.x, 0);
  c.position.y = hop.x;
  const s = 1 + Math.max(0, hop.x) * 0.1;
  c.scale.setScalar(s);
  world.setFlash(glowColor, Math.max(0, glow.x));
  const g = glint < 0 ? 0 : glint / GLINT_TIME;
  world.setSweep(g > 0 && g < 1 ? TAU * (g * g * (3 - 2 * g)) : 0);
  renderer.render(world.scene, world.camera);
}

function frame(now: number) {
  const real = (now - last) / 1000;
  last = now;
  // Follow real time after a slow frame, but in small steps so the springs stay stable.
  let left = Math.min(0.1, real);
  while (left > 0) {
    const dt = Math.min(1 / 120, left);
    for (const s of springs) s.step(dt);
    left -= dt;
  }
  if (glint >= 0) {
    glint += Math.min(0.1, real);
    if (glint >= GLINT_TIME) glint = -1;
  }
  if (probe) {
    probe.push(real);
    if (probe.length >= 36) {
      const sorted = probe.slice(4).sort((a, b) => a - b);
      probe = null;
      if (sorted[Math.floor(sorted.length / 2)] > 0.05) {
        fail();
        return;
      }
    }
  }
  if (glint < 0 && springs.every((s) => s.still)) {
    for (const s of springs) s.settle();
    // Drop whole turns so the numbers never grow.
    rx.x = rx.to = REST.x;
    ry.x = ry.to = REST.y;
    draw();
    stop();
    return;
  }
  draw();
}

function start() {
  if (running || !renderer || !showing()) return;
  running = true;
  last = performance.now();
  renderer.setAnimationLoop(frame);
}

function stop() {
  running = false;
  renderer?.setAnimationLoop(null);
}

/** Carries on, or pauses, when the coin comes into or goes out of sight. */
function refresh() {
  if (!showing()) stop();
  else if (glint >= 0 || !springs.every((s) => s.still)) start();
}

function scheduleGlint() {
  window.clearTimeout(glintTimer);
  if (!renderer) return;
  glintTimer = window.setTimeout(() => {
    if (showing() && glint < 0) {
      glint = 0;
      start();
    }
    scheduleGlint();
  }, GLINT_EVERY);
}

/** Moves the canvas into the newest host. */
function place() {
  const h = top();
  if (!h || !canvas || !renderer || !world) return;
  if (canvas.parentElement !== h.el) h.el.appendChild(canvas);
  const size = pixels(h.el.clientWidth);
  if (canvas.width !== size) renderer.setSize(size, size, false);
  world.setTheme(h.theme);
  draw();
  h.onReady();
}

function play(move: CoinMove) {
  const m = MOVES[move];
  if (m.glow) {
    glowColor = m.color;
    glow.x = m.glow * 0.4;
    glow.v = m.glow * 9;
  }
  if (move === 'in') {
    rx.to += TAU * 2;
    hop.v = 4.6;
  } else if (move === 'out') {
    rx.to -= TAU;
    hop.v = -3;
  } else {
    ry.to += TAU;
    hop.v = 1.2;
  }
  start();
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (renderer) refresh();
    else void revive();
  });
}

/** Shows the live coin inside `el`. Calls `onFail` if this phone can't run it. */
export async function mountCoin(el: HTMLElement, opts: { theme: CoinTheme; onReady: () => void; onFail: () => void }): Promise<CoinHandle | null> {
  if (failed) {
    opts.onFail();
    return null;
  }
  const host: Host = { el, visible: true, covered: false, ...opts };
  hosts.push(host);
  const io = new IntersectionObserver(([e]) => {
    host.visible = e.isIntersecting;
    if (top() === host) refresh();
  });
  io.observe(el);

  const release = () => {
    io.disconnect();
    const i = hosts.indexOf(host);
    if (i < 0) return;
    const wasTop = i === hosts.length - 1;
    hosts.splice(i, 1);
    if (!wasTop) return;
    stop();
    for (const s of springs) s.settle();
    rx.x = rx.to = REST.x;
    ry.x = ry.to = REST.y;
    leanX.x = leanX.to = leanY.x = leanY.to = 0;
    glint = -1;
    if (hosts.length) place();
    else {
      canvas?.remove();
      window.clearTimeout(glintTimer);
    }
  };

  try {
    await (booting ??= boot(opts.theme, el.clientWidth));
  } catch {
    fail();
    return null;
  }
  if (failed || !hosts.includes(host)) return null;
  if (top() === host) {
    place();
    scheduleGlint();
  }
  return {
    play: (m) => top() === host && play(m),
    lean(x, y) {
      if (top() !== host) return;
      if (Math.abs(leanX.to - x) + Math.abs(leanY.to - y) < 0.006) return;
      leanX.to = x;
      leanY.to = y;
      start();
    },
    cover(on) {
      if (host.covered === on) return;
      host.covered = on;
      if (top() === host) refresh();
    },
    setTheme(theme) {
      host.theme = theme;
      if (top() !== host) return;
      world?.setTheme(theme);
      if (!running) draw();
    },
    release,
  };
}
