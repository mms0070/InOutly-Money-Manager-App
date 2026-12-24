import { motion } from 'motion/react';
import { Backspace } from '@phosphor-icons/react';
import { feedback } from '../../lib/feedback';

export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '00' | '.' | '+' | '−' | '×' | '÷' | 'back' | 'clear' | '=' | 'done';

const LAYOUT: PadKey[][] = [
  ['7', '8', '9', 'back'],
  ['4', '5', '6', '÷'],
  ['1', '2', '3', '×'],
  ['00', '0', '.', '−'],
  ['clear', '=', '+', 'done'],
];

const OPS = new Set(['+', '−', '×', '÷']);

/** Applies a pad key to the expression string, keeping it always valid. */
export function applyKey(expr: string, key: PadKey): string {
  if (key === 'clear') return '';
  if (key === 'back') return expr.slice(0, -1);
  if (key === '=' || key === 'done') return expr;
  const last = expr.slice(-1);
  if (OPS.has(key)) {
    if (!expr) return expr;
    if (OPS.has(last)) return expr.slice(0, -1) + key;
    if (last === '.') return expr.slice(0, -1) + key;
    return expr + key;
  }
  const current = expr.split(/[+−×÷]/).pop() ?? '';
  if (key === '.') {
    if (current.includes('.')) return expr;
    return expr + (current === '' ? '0.' : '.');
  }
  // Max 2 decimals per number, max 12 digits per number.
  if (current.includes('.') && current.split('.')[1].length >= 2) return expr;
  if (current.replace('.', '').length >= 12) return expr;
  if (current === '0' && key !== '00') return expr.slice(0, -1) + key;
  if ((current === '' || current === '0') && key === '00') return current === '' ? expr + '0' : expr;
  return expr + key;
}

export function NumberPad({ onKey, doneLabel = 'Done' }: { onKey: (k: PadKey) => void; doneLabel?: string }) {
  return (
    <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Amount keypad">
      {LAYOUT.flat().map((k) => {
        const isOp = OPS.has(k) || k === '=';
        const isDone = k === 'done';
        const label =
          k === 'back' ? <Backspace size={24} aria-hidden /> : k === 'clear' ? 'C' : isDone ? doneLabel : k;
        return (
          <motion.button
            key={k}
            type="button"
            whileTap={{ scale: 0.94, transition: { duration: 0.05 } }}
            aria-label={k === 'back' ? 'Backspace' : k === 'clear' ? 'Clear' : k === '−' ? 'Minus' : k === '×' ? 'Multiply' : k === '÷' ? 'Divide' : undefined}
            onClick={() => {
              feedback('tap');
              onKey(k);
            }}
            className={`tnum grid h-[clamp(46px,6.4dvh,56px)] place-items-center short:h-[38px] rounded-[16px] font-medium ${
              isDone
                ? 'gold-fill text-[17px] font-semibold'
                : isOp
                  ? 'key key-op text-[24px] text-gold'
                  : k === 'clear' || k === 'back'
                    ? 'key text-[19px] text-text-2'
                    : 'key text-[24px] text-text'
            }`}
          >
            {label}
          </motion.button>
        );
      })}
    </div>
  );
}
