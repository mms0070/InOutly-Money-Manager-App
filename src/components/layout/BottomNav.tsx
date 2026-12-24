import { motion } from 'motion/react';
import { BookOpenText, ChartDonut, House, Plus, SquaresFour, type Icon } from '@phosphor-icons/react';
import { useUI, type Tab } from '../../state/ui';
import { spring } from '../../lib/motion';
import { feedback } from '../../lib/feedback';

const TABS: { id: Tab; label: string; icon: Icon }[] = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'book', label: 'Book', icon: BookOpenText },
  { id: 'reports', label: 'Reports', icon: ChartDonut },
  { id: 'more', label: 'More', icon: SquaresFour },
];

/** Floating tab bar. A small gold lamp slides along the top edge and lights the current tab. */
export function BottomNav() {
  const tab = useUI((s) => s.tab);
  const setTab = useUI((s) => s.setTab);
  const openEntry = useUI((s) => s.openEntry);

  const item = (t: (typeof TABS)[number]) => {
    const active = tab === t.id;
    const I = t.icon;
    return (
      <button
        key={t.id}
        type="button"
        onClick={() => {
          if (active) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
          feedback('tap');
          setTab(t.id);
          window.scrollTo({ top: 0 });
        }}
        aria-current={active ? 'page' : undefined}
        className="relative flex h-[66px] flex-1 flex-col items-center justify-center gap-1 rounded-3xl"
      >
        {active && (
          <motion.span layoutId="nav-lamp" className="pointer-events-none absolute inset-0" transition={spring.soft} aria-hidden>
            <span className="absolute left-1/2 top-0 h-[3px] w-8 -translate-x-1/2 rounded-b-full bg-gold shadow-[0_2px_12px_1px_var(--gold)]" />
            <span className="lamp-beam absolute left-1/2 top-[3px] h-[52px] w-[60px] -translate-x-1/2" />
          </motion.span>
        )}
        <motion.span className="relative grid size-6 place-items-center" animate={{ y: active ? -1 : 0, scale: active ? 1.06 : 1 }} transition={spring.pop} aria-hidden>
          <I size={24} className={`absolute text-text-3 transition-opacity duration-150 ${active ? 'opacity-0' : 'opacity-100'}`} />
          <I size={24} weight="fill" className={`absolute text-gold transition-opacity duration-150 ${active ? 'opacity-100' : 'opacity-0'}`} />
        </motion.span>
        <span className={`relative text-[12px] font-semibold transition-colors ${active ? 'text-text' : 'text-text-3'}`}>{t.label}</span>
      </button>
    );
  };

  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px]">
      <div className="nav-fade absolute inset-x-0 bottom-0 h-[132px]" aria-hidden />
      <div className="relative px-3 pb-[calc(env(safe-area-inset-bottom)+10px)]">
        <div className="nav-dock pointer-events-auto flex items-center rounded-[26px] px-1.5">
          {TABS.slice(0, 2).map(item)}
          <div className="flex w-[78px] shrink-0 justify-center">
            <motion.button
              type="button"
              aria-label="Add entry"
              onClick={() => {
                feedback('tap');
                openEntry();
              }}
              whileTap="press"
              initial={false}
              variants={{ press: { scale: 0.9 } }}
              transition={spring.pop}
              className="gold-disc -mt-7 grid size-[64px] place-items-center rounded-full ring-[5px] ring-[var(--bg)]"
            >
              <motion.span variants={{ press: { rotate: 90 } }} transition={spring.pop} className="grid place-items-center">
                <Plus size={27} weight="bold" />
              </motion.span>
            </motion.button>
          </div>
          {TABS.slice(2).map(item)}
        </div>
      </div>
    </nav>
  );
}
