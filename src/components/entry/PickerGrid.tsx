import { motion } from 'motion/react';
import { Plus } from '@phosphor-icons/react';
import { useState } from 'react';
import { TintIcon } from '../ui/Money';

export interface PickerItem {
  id: string;
  label: string;
  icon: string;
  color: string;
  sub?: string;
}

export function PickerGrid({
  title,
  items,
  selectedId,
  onPick,
  onCreate,
  createLabel,
}: {
  title: string;
  items: PickerItem[];
  selectedId?: string;
  onPick: (id: string) => void;
  onCreate?: (name: string) => void;
  createLabel?: string;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="font-serif text-[18px] font-semibold text-text">{title}</p>
        {onCreate && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="hit relative -mr-2 flex h-9 items-center gap-1 rounded-xl px-2.5 text-[14px] font-semibold text-gold hover:bg-gold-soft">
            <Plus size={14} weight="bold" aria-hidden /> {createLabel ?? 'New'}
          </button>
        )}
      </div>
      {adding && onCreate && (
        <form
          className="mb-2.5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onCreate(name.trim());
            setName('');
            setAdding(false);
          }}
        >
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name"
            aria-label={createLabel ?? 'New name'}
            className="h-11 min-w-0 flex-1 rounded-xl bg-surface-2 px-3.5 text-[16px] outline-none hairline focus:shadow-[inset_0_0_0_1.5px_var(--gold)]"
          />
          <button type="submit" className="gold-fill h-11 rounded-xl px-5 text-[15px] font-semibold">
            Add
          </button>
        </form>
      )}
      <div className="-mx-2 grid max-h-[min(330px,calc(62dvh-170px))] short:max-h-[38dvh] grid-cols-4 gap-1 overflow-y-auto px-2 pb-1" role="listbox" aria-label={title}>
        {items.map((it, i) => {
          const selected = it.id === selectedId;
          return (
            <motion.button
              key={it.id}
              type="button"
              role="option"
              aria-selected={selected}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0, transition: { delay: Math.min(i * 0.016, 0.2) } }}
              whileTap={{ scale: 0.92 }}
              onClick={() => onPick(it.id)}
              className={`flex min-h-[92px] flex-col items-center gap-1.5 rounded-[18px] px-1 pb-2 pt-2.5 text-center transition-colors ${
                selected ? 'bg-gold-soft shadow-[inset_0_0_0_1.5px_var(--gold)]' : 'hover:bg-surface-2'
              }`}
            >
              <TintIcon icon={it.icon} color={it.color} size={46} />
              <span className="line-clamp-2 text-[13px] font-medium leading-[1.15] text-text">{it.label}</span>
              {it.sub && <span className="tnum text-[12.5px] leading-none text-text-3">{it.sub}</span>}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
