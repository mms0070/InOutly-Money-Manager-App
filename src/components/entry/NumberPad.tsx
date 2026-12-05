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
          k === 'back' ? <Backspace size={22} weight="duotone" aria-hidden /> : k === 'clear' ? 'C' : isDone ? doneLabel : k;
        return (
          <motion.button
            key={k}
            type="button"
            whileTap={{ scale: 0.93 }}
            aria-label={k === 'back' ? 'Backspace' : k === 'clear' ? 'Clear' : k === '−' ? 'Minus' : k === '×' ? 'Multiply' : k === '÷' ? 'Divide' : undefined}
            onClick={() => {
              feedback('tap');
              onKey(k);
            }}
            className={`grid h-[52px] place-items-center rounded-2xl text-[21px] font-medium tnum transition-colors ${
              isDone
                ? 'gold-fill text-[16px] font-semibold'
                : isOp
                  ? 'bg-gold-soft text-gold'
                  : k === 'clear' || k === 'back'
                    ? 'bg-surface-3 text-text-2'
                    : 'bg-surface-2 text-text hover:bg-surface-3'
            }`}
          >
            {label}
          </motion.button>
        );
      })}
    </div>
  );
}
