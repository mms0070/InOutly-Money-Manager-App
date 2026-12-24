import { animate, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react';
import { useEffect, type CSSProperties } from 'react';
import { medallion, rosette } from '../../lib/guilloche';

/**
 * Banknote line work with a band of light over it. `light` (-1…1) moves the light, for example
 * with the tilt of the phone; without it the light crosses once when the engraving appears.
 */
export function Engraving({ pattern, className = '', style, light }: { pattern: 'medallion' | 'rosette'; className?: string; style?: CSSProperties; light?: MotionValue<number> }) {
  const image = pattern === 'medallion' ? medallion() : rosette();
  const own = useMotionValue(-1.2);
  const x = useTransform(light ?? own, (v) => `${v * 100}%`);
  useEffect(() => {
    if (light) return;
    const c = animate(own, 1.2, { duration: 1.6, delay: 0.25, ease: [0.4, 0, 0.2, 1] });
    return () => c.stop();
  }, [light, own]);
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute overflow-hidden ${className}`}
      style={{ background: 'var(--engrave)', maskImage: image, WebkitMaskImage: image, maskSize: '100% 100%', WebkitMaskSize: '100% 100%', ...style }}
    >
      <motion.div className="absolute inset-0 will-change-transform" style={{ x, background: 'linear-gradient(105deg, transparent 32%, var(--sheen) 50%, transparent 68%)' }} />
    </div>
  );
}
