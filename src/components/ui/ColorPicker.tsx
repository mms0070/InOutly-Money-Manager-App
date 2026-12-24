import { motion } from 'motion/react';
import { Check } from '@phosphor-icons/react';
import { PALETTE } from '../../lib/icons';
import { feedback } from '../../lib/feedback';
import { spring } from '../../lib/motion';

/** What a screen reader says for each colour, in the order of PALETTE. */
const NAMES = ['Gold', 'Coral', 'Rose', 'Violet', 'Blue', 'Teal', 'Green', 'Lime', 'Orange', 'Stone'];

/** The ten colours an account or category can have, in two even rows. */
export function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <div>
      <p className="mb-1 text-[13px] font-medium text-text-2">Colour</p>
      <div role="radiogroup" aria-label="Colour" className="grid grid-cols-5">
        {PALETTE.map((c, i) => {
          const on = c === value;
          return (
            <motion.button
              key={c}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={NAMES[i]}
              whileTap={{ scale: 0.88 }}
              onClick={() => {
                feedback('toggle');
                onChange(c);
              }}
              className="grid h-12 place-items-center rounded-2xl"
            >
              <span
                className="grid size-9 place-items-center rounded-full text-[#17140e] transition-shadow duration-200"
                style={{ backgroundColor: c, boxShadow: on ? '0 0 0 3px var(--sheet), 0 0 0 5px var(--text)' : '0 0 0 0 transparent, 0 0 0 0 transparent' }}
              >
                {on && (
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring.pop} aria-hidden>
                    <Check size={18} weight="bold" />
                  </motion.span>
                )}
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
