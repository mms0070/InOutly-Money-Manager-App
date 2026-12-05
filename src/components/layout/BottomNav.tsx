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
          if (!active) feedback('tap');
          setTab(t.id);
          window.scrollTo({ top: 0 });
        }}
        aria-current={active ? 'page' : undefined}
        className="relative flex h-[60px] flex-1 flex-col items-center justify-center gap-1"
      >
        {active && <motion.span layoutId="nav-dot" className="absolute top-1.5 h-1 w-6 rounded-full bg-gold" transition={spring.pop} />}
        <I size={24} weight={active ? 'fill' : 'regular'} className={active ? 'text-gold' : 'text-text-3'} aria-hidden />
        <span className={`text-[11px] font-semibold ${active ? 'text-text' : 'text-text-3'}`}>{t.label}</span>
      </button>
    );
  };

  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px]">
      <div className="safe-bottom border-t border-border bg-surface shadow-[0_-12px_32px_-18px_rgba(0,0,0,0.6)]">
        <div className="flex items-end px-2">
          {TABS.slice(0, 2).map(item)}
          <div className="flex w-[76px] shrink-0 justify-center">
            <motion.button
              type="button"
              aria-label="Add entry"
              onClick={() => {
                feedback('tap');
                openEntry();
              }}
              whileTap={{ scale: 0.9 }}
              whileHover={{ scale: 1.04 }}
              className="gold-fill -mt-6 mb-2 grid size-[60px] place-items-center rounded-[22px] shadow-[0_14px_32px_-10px_rgba(226,194,125,0.7)] ring-4 ring-[var(--bg)]"
            >
              <Plus size={28} weight="bold" />
            </motion.button>
          </div>
          {TABS.slice(2).map(item)}
        </div>
      </div>
    </nav>
  );
}
