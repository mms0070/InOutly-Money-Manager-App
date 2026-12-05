import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Plus } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { Button, IconButton } from '../components/ui/Button';
import { Field } from '../components/ui/Controls';
import { Segmented } from '../components/ui/Segmented';
import { Sheet } from '../components/ui/Sheet';
import { TintIcon } from '../components/ui/Money';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { saveCategory } from '../db/repo';
import { db } from '../db/db';
import type { Category, CategoryType } from '../db/types';
import { CATEGORY_ICON_KEYS, PALETTE, guessIcon } from '../lib/icons';
import { toast } from '../state/toast';
import { feedback } from '../lib/feedback';

export function CategoriesScreen() {
  const { categories, entries } = useData();
  const popScreen = useUI((s) => s.popScreen);
  const [type, setType] = useState<CategoryType>('out');
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) if (e.categoryId) m.set(e.categoryId, (m.get(e.categoryId) ?? 0) + 1);
    return m;
  }, [entries]);
  const list = categories.filter((c) => c.type === type).sort((a, b) => Number(a.archived) - Number(b.archived) || a.order - b.order);
  const activeList = list.filter((c) => !c.archived);

  const move = async (c: Category, dir: -1 | 1) => {
    const idx = activeList.findIndex((x) => x.id === c.id);
    const other = activeList[idx + dir];
    if (!other) return;
    await db.transaction('rw', db.categories, async () => {
      await db.categories.update(c.id, { order: other.order });
      await db.categories.update(other.id, { order: c.order });
    });
    feedback('tap');
  };

  return (
    <div className="pb-16">
      <ScreenHeader
        title="Categories"
        onBack={popScreen}
        actions={
          <IconButton label="Add category" onClick={() => setEditing('new')}>
            <Plus size={22} weight="bold" />
          </IconButton>
        }
      />
      <div className="px-5">
        <Segmented<CategoryType>
          label="Category type"
          value={type}
          onChange={setType}
          options={[
            { value: 'out', label: 'Money out', tone: 'out' },
            { value: 'in', label: 'Money in', tone: 'in' },
          ]}
        />
        <div className="mt-4 divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
          {list.map((c, i) => (
            <motion.div key={c.id} layout initial={{ opacity: 0 }} animate={{ opacity: c.archived ? 0.55 : 1 }} className="flex items-center gap-1 pr-2">
              <button type="button" onClick={() => setEditing(c)} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left hover:bg-surface-2">
                <TintIcon icon={c.icon} color={c.color} size={38} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-text">{c.name}</span>
                  <span className="block text-[12.5px] text-text-3">
                    {counts.get(c.id) ?? 0} entries{c.archived ? ' · archived' : ''}
                  </span>
                </span>
              </button>
              {!c.archived && (
                <>
                  <IconButton label={`Move ${c.name} up`} onClick={() => void move(c, -1)} disabled={i === 0} className="size-9 disabled:opacity-25">
                    <ArrowUp size={16} />
                  </IconButton>
                  <IconButton label={`Move ${c.name} down`} onClick={() => void move(c, 1)} disabled={i === activeList.length - 1} className="size-9 disabled:opacity-25">
                    <ArrowDown size={16} />
                  </IconButton>
                </>
              )}
            </motion.div>
          ))}
        </div>
      </div>
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'New category' : editing ? 'Edit category' : ''}>
        {editing && <CategoryForm key={editing === 'new' ? 'new' : editing.id} value={editing} type={type} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  );
}

function CategoryForm({ value, type, onDone }: { value: Category | 'new'; type: CategoryType; onDone: () => void }) {
  const isNew = value === 'new';
  const [name, setName] = useState(isNew ? '' : value.name);
  const [icon, setIcon] = useState(isNew ? 'other' : value.icon);
  const [iconTouched, setIconTouched] = useState(!isNew);
  const [color, setColor] = useState(isNew ? PALETTE[4] : value.color);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!name.trim()) return setError('Give the category a name');
    await saveCategory({ ...(isNew ? {} : { id: value.id }), name: name.trim(), type: isNew ? type : value.type, icon, color });
    feedback('success');
    toast({ message: isNew ? 'Category added' : 'Category updated', tone: 'success' });
    onDone();
  };

  return (
    <div className="space-y-4 pb-2">
      <div className="flex items-center gap-3">
        <TintIcon icon={icon} color={color} size={56} />
        <Field
          className="flex-1"
          label="Name"
          value={name}
          maxLength={32}
          onChange={(e) => {
            setName(e.target.value);
            if (!iconTouched) setIcon(guessIcon(e.target.value));
          }}
          error={error || undefined}
          placeholder="e.g. Groceries"
        />
      </div>
      <div>
        <p className="mb-1.5 text-[13px] font-medium text-text-2">Icon</p>
        <div className="grid max-h-[176px] grid-cols-7 gap-1.5 overflow-y-auto rounded-2xl bg-surface-2 p-2">
          {CATEGORY_ICON_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              aria-label={`Icon ${k}`}
              aria-pressed={k === icon}
              onClick={() => {
                setIcon(k);
                setIconTouched(true);
              }}
              className={`grid aspect-square place-items-center rounded-xl ${k === icon ? 'bg-gold-soft shadow-[inset_0_0_0_1.5px_var(--gold)]' : 'hover:bg-surface-3'}`}
            >
              <TintIcon icon={k} color={k === icon ? color : '#9A9488'} size={30} className="bg-transparent!" />
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-[13px] font-medium text-text-2">Colour</p>
        <div className="flex flex-wrap gap-2">
          {PALETTE.map((c) => (
            <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={c === color} onClick={() => setColor(c)} className={`size-10 rounded-full ${c === color ? 'scale-110 ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--surface)]' : ''}`} style={{ backgroundColor: c }} />
          ))}
        </div>
      </div>
      <Button variant="gold" size="lg" block onClick={() => void submit()}>
        {isNew ? 'Add category' : 'Save'}
      </Button>
      {!isNew && (
        <Button
          variant="ghost"
          block
          onClick={async () => {
            await saveCategory({ id: value.id, name: value.name, type: value.type, archived: !value.archived });
            toast({ message: value.archived ? 'Category restored' : 'Category archived — past entries keep it' });
            onDone();
          }}
        >
          {value.archived ? 'Restore category' : 'Archive category'}
        </Button>
      )}
    </div>
  );
}
