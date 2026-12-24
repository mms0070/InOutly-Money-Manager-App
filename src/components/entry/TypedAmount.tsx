import { useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { textEms } from '../../lib/digits';

/** The amount while it is being typed: each new digit drops into place, the others stay put. */
export function TypedAmount({ text, symbol, empty, caret, className = '' }: { text: string; symbol: string; empty: boolean; caret: boolean; className?: string }) {
  let digits = 0;
  const glyphs = [...text].map((ch) => (/\d/.test(ch) ? { key: `d${digits++}`, ch, digit: true } : { key: `${ch}${digits}`, ch, digit: false }));
  // Long amounts shrink so they always fit on one line.
  const ems = textEms(text) + symbol.length * 0.3 + 0.55;
  return (
    <span className={`flex items-baseline justify-center whitespace-nowrap font-semibold tracking-[-0.03em] ${className}`} style={{ fontSize: `min(var(--amount, 56px), calc(100cqw / ${ems.toFixed(2)}))` }}>
      <span className="mr-[0.22em] text-[0.42em] font-medium tracking-normal opacity-90">{symbol}</span>
      <span className={`tnum leading-none ${empty ? 'opacity-35' : ''}`}>
        {glyphs.map((g) => (
          <span key={g.key} className={`inline-block ${g.digit && !empty ? 'type-in' : ''}`}>
            {g.ch}
          </span>
        ))}
      </span>
      {caret && <Caret />}
    </span>
  );
}

/** Blinks with a timer: a CSS animation would redraw the screen on every frame for as long as the form is open. */
function Caret() {
  const ref = useRef<HTMLSpanElement>(null);
  const still = useReducedMotion();
  useEffect(() => {
    if (still) return;
    let on = true;
    const t = window.setInterval(() => {
      on = !on;
      if (ref.current) ref.current.style.opacity = on ? '1' : '0';
    }, 550);
    return () => window.clearInterval(t);
  }, [still]);
  return <span ref={ref} className="ml-[0.06em] h-[0.78em] w-[2.5px] self-center rounded-full bg-current" aria-hidden />;
}
