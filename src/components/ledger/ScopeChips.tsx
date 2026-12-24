import { motion } from 'motion/react';
import { useId } from 'react';
import { useData } from '../../state/data';
import { useUI } from '../../state/ui';
import { spring } from '../../lib/motion';

/** All accounts / one account. When one account is chosen, every balance shown is that account's own. */
export function ScopeChips() {
  const { activeAccounts } = useData();
  const scope = useUI((s) => s.scope);
  const setScope = useUI((s) => s.setScope);
  const id = useId();
  const items = [{ id: null as string | null, name: 'All accounts' }, ...activeAccounts.map((a) => ({ id: a.id as string | null, name: a.name }))];
  return (
    <div className="-mx-5">
      <div className="no-scrollbar -my-2 flex gap-2 overflow-x-auto px-5 py-2" role="radiogroup" aria-label="Account">
        {items.map((it) => {
          const active = scope === it.id;
          return (
            <button
              key={it.id ?? 'all'}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setScope(it.id)}
              className={`hit relative h-10 shrink-0 rounded-full px-4 text-[14px] font-semibold transition-colors ${active ? 'text-on-coin' : 'bg-surface text-text-2 hairline hover:text-text'}`}
            >
              {active && <motion.span layoutId={`scope-${id}`} className="gold-fill absolute inset-0 rounded-full" transition={spring.pop} />}
              <span className="relative">{it.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
