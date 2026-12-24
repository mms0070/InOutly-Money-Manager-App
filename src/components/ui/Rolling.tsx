import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { figureEms, splitFigure } from '../../lib/digits';
import { useFmt } from '../../state/settings';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Money figure whose digits roll into place, like the counter on a till.
 * Screen readers get the plain figure. `ready` holds it at zero until the screen is uncovered;
 * `fast` keeps up with a finger moving along a chart.
 */
export function RollingMoney({
  value,
  sign,
  className = '',
  ready = true,
  still = false,
  fast = false,
  maxSize,
}: {
  value: number;
  sign?: 'auto' | 'always' | 'never';
  className?: string;
  ready?: boolean;
  /** Show the figure at once, without rolling up from zero. */
  still?: boolean;
  fast?: boolean;
  /** Largest font size in px. The figure shrinks to fit the nearest `@container`. */
  maxSize?: number;
}) {
  const fmt = useFmt();
  const text = fmt.money(value, sign);
  const glyphs = useMemo(() => splitFigure(text), [text]);
  const [started, setStarted] = useState(still);

  useEffect(() => {
    if (!ready || started) return;
    const id = requestAnimationFrame(() => setStarted(true));
    return () => cancelAnimationFrame(id);
  }, [ready, started]);

  const style = {
    '--roll-ms': fast ? '160ms' : undefined,
    fontSize: maxSize ? `min(${maxSize}px, calc(100cqw / ${figureEms(glyphs).toFixed(2)}))` : undefined,
  } as CSSProperties;

  // Symbol and paisa step back a little in a big figure; at small sizes they stay fully readable.
  const quiet = `text-[0.58em] font-medium ${maxSize && maxSize >= 30 ? 'opacity-60' : ''}`;
  let whole = 0;
  return (
    <span className={`tnum inline-flex items-baseline whitespace-nowrap ${className}`} style={style}>
      <span className="sr-only">{text}</span>
      {glyphs.map((g) => {
        if (g.kind === 'prefix') {
          return (
            <span key={g.key} aria-hidden className={`mr-[0.32em] ${quiet}`}>
              {g.ch}
            </span>
          );
        }
        if (g.kind === 'sep') {
          return (
            <span key={g.key} aria-hidden className={started ? 'roll-in' : ''}>
              {g.ch}
            </span>
          );
        }
        const small = g.kind === 'dot' || g.kind === 'decimal' ? quiet : '';
        if (g.kind === 'dot') {
          return (
            <span key={g.key} aria-hidden className={small}>
              {g.ch}
            </span>
          );
        }
        const delay = fast ? 0 : whole++ * 40;
        return (
          <span key={g.key} aria-hidden className={`roll ${small}`}>
            <span className={`roll-strip ${started ? '' : 'will-change-transform'}`} style={{ '--d': started ? Number(g.ch) : 0, '--roll-delay': `${delay}ms` } as CSSProperties}>
              {DIGITS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
