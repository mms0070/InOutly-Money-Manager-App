import { AnimatePresence, motion } from 'motion/react';
import { useRef, type ReactNode } from 'react';
import { spring } from '../../lib/motion';

const swap = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 26 }),
  shown: { opacity: 1, x: 0, transition: { x: spring.soft, opacity: { duration: 0.18 } } },
  leave: (dir: number) => ({ opacity: 0, x: dir * -18, transition: { duration: 0.1 } }),
};

/** Content that changes with a date or step: a later one slides in from the right, an earlier one from the left. */
export function SlideSwap({ id, children, className = '' }: { id: number; children: ReactNode; className?: string }) {
  const last = useRef(id);
  const dir = useRef(1);
  if (last.current !== id) {
    dir.current = id > last.current ? 1 : -1;
    last.current = id;
  }
  return (
    <div className="relative">
      <AnimatePresence mode="popLayout" initial={false} custom={dir.current}>
        <motion.div key={id} custom={dir.current} variants={swap} initial="enter" animate="shown" exit="leave" className={className}>
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
