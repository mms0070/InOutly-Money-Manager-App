import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect, useState } from 'react';
import coinFront from '../assets/coin-front.webp';
import coinDark from '../assets/coin-dark.webp';
import coinLight from '../assets/coin-light.webp';
import { hideSplash, pageShown } from '../native/platform';
import { useIntro } from '../state/intro';
import { useTheme } from '../state/theme';
import { MARK_STROKES } from '../three/coinArt';

/** Matches Android's own splash icon (288dp canvas), so one turns into the other without a jump. */
const ICON = 288;
/** Coin image box at which its arrows are exactly the size of the splash icon's arrows. */
const COIN = 299;

/** Shortest time the coin stays after its strike began, even if the data is ready sooner. */
const HOLD = 900;

const markPath = MARK_STROKES.map(([a, b, c, d]) => `M${a},${b}L${c},${d}`).join('');

/**
 * App opening. Android shows the gold arrows; here they are struck into a coin, and once the data
 * is ready the coin flips into its place on Home while the balance rolls in.
 *
 * `onPlaying`: the strike has started. It runs without the main thread, so this is the moment for
 * the app to do its loading.
 */
export function Splash({ ready, onPlaying }: { ready: boolean; onPlaying: () => void }) {
  const reduce = useReducedMotion();
  const theme = useTheme((s) => s.resolved);
  const [phase, setPhase] = useState<'strike' | 'land' | 'gone'>('strike');
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(true);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);
  const turn = useMotionValue(0);
  const backTurn = useTransform(turn, (v) => v - 180);
  const frontOn = useTransform(turn, (v) => (v < 90 ? 1 : 0));
  // Not quite 0, so that the image is ready to draw before it turns into view.
  const backOn = useTransform(turn, (v) => (v < 90 ? 0.001 : 1));

  useEffect(() => {
    let live = true;
    let t = 0;
    // Two frames in, this screen is painted and Android's splash can fade out over it.
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => {
        void hideSplash();
        void pageShown().then(() => {
          if (!live) return;
          setPlaying(true);
          onPlaying();
          t = window.setTimeout(() => setHeld(false), reduce ? 200 : HOLD);
        });
      });
    });
    return () => {
      live = false;
      cancelAnimationFrame(id);
      window.clearTimeout(t);
    };
  }, [reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  // The page stays put until the coin has landed: it flies to where its place is now.
  const gone = phase === 'gone';
  useEffect(() => {
    if (gone) return;
    const root = document.documentElement.style;
    root.overflow = 'hidden';
    return () => {
      root.overflow = '';
    };
  }, [gone]);

  // The app is up and the opening still has time to run: use it to get the 3D coin ready.
  useEffect(() => {
    if (!ready || !held || reduce) return;
    const box = document.querySelector('[data-coin-slot]')?.clientWidth;
    if (box) void import('../three/coinStage').then((m) => m.prepareCoin(theme, box)).catch(() => undefined);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!ready || held) return;
    const finish = () => {
      useIntro.setState({ revealed: true, landed: true });
      setPhase('gone');
    };
    setPhase('land');
    useIntro.setState({ revealed: true });
    const slot = document.querySelector('[data-coin-slot]')?.getBoundingClientRect();
    if (reduce || !slot) {
      const t = window.setTimeout(finish, 260);
      return () => window.clearTimeout(t);
    }
    const fly = { type: 'spring', stiffness: 150, damping: 21, mass: 0.9, restDelta: 0.4, restSpeed: 4 } as const;
    const runs = [
      animate(x, slot.left + slot.width / 2 - window.innerWidth / 2, fly),
      animate(y, slot.top + slot.height / 2 - window.innerHeight / 2, { ...fly, stiffness: 120 }),
      animate(scale, slot.width / COIN, { ...fly, restDelta: 0.002, restSpeed: 0.02 }),
      animate(turn, 180, { duration: 0.6, ease: [0.35, 0, 0.2, 1] }),
    ];
    let live = true;
    void Promise.all(runs).then(() => live && finish());
    return () => {
      live = false;
      for (const r of runs) r.stop();
    };
  }, [ready, held, reduce, x, y, scale, turn]);

  if (gone) return null;
  const landing = phase === 'land';

  return (
    <div data-splash data-playing={playing || undefined} className={`fixed inset-0 z-[100] ${landing ? 'pointer-events-none' : ''}`} role={landing ? undefined : 'status'} aria-label={landing ? undefined : 'Opening InOutly'} aria-hidden={landing || undefined}>
      <motion.div className="splash-ground absolute inset-0 will-change-[opacity]" initial={false} animate={{ opacity: landing ? 0 : 1 }} transition={{ duration: 0.45, ease: [0.3, 0, 0.2, 1] }} />

      <motion.div className="absolute left-1/2 top-1/2 will-change-transform" style={{ x, y, scale, width: COIN, height: COIN, marginLeft: -COIN / 2, marginTop: -COIN / 2, opacity: reduce && landing ? 0 : 1 }}>
        <div className="absolute inset-0" style={{ perspective: 1100 }}>
          <motion.div className="absolute inset-0" style={{ rotateY: turn, opacity: frontOn }}>
            <img src={coinFront} alt="" className="splash-coin absolute inset-0 size-full" />
            {!reduce && (
              <div className="absolute inset-0 overflow-hidden" style={{ maskImage: 'radial-gradient(circle, #000 43%, transparent 43.6%)', WebkitMaskImage: 'radial-gradient(circle, #000 43%, transparent 43.6%)' }}>
                <div className="splash-shine absolute inset-0" />
              </div>
            )}
          </motion.div>
          <motion.img src={theme === 'light' ? coinLight : coinDark} alt="" className="absolute inset-0 size-full" style={{ rotateY: backTurn, opacity: backOn }} />
        </div>
        {!reduce && (
          <svg viewBox="0 0 108 108" width={ICON} height={ICON} className="splash-mark absolute" style={{ left: (COIN - ICON) / 2, top: (COIN - ICON) / 2 }} aria-hidden>
            <defs>
              <linearGradient id="splash-gold" gradientUnits="userSpaceOnUse" x1="34" y1="33" x2="74" y2="75">
                <stop offset="0" stopColor="#F3DCA0" />
                <stop offset="0.5" stopColor="#E2C27D" />
                <stop offset="1" stopColor="#B8893A" />
              </linearGradient>
            </defs>
            <path d={markPath} fill="none" stroke="url(#splash-gold)" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </motion.div>

      <motion.div className="absolute inset-x-0 text-center will-change-[opacity]" style={{ top: 'calc(50% + 158px)' }} initial={false} animate={{ opacity: landing ? 0 : 1 }} transition={{ duration: 0.18 }}>
        <div className="splash-title">
          <p className="splash-name font-serif text-[40px] font-semibold leading-none tracking-[-0.01em]">InOutly</p>
          <p className="mt-3 text-[14px] text-[#a9a394]">Daily money tracker</p>
        </div>
      </motion.div>
    </div>
  );
}
