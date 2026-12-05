import { AnimatePresence, motion } from 'motion/react';
import { CalendarBlank, CheckCircle, NotePencil, SealCheck, Trash, ArrowRight, X } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Sheet } from '../ui/Sheet';
import { Segmented } from '../ui/Segmented';
import { Button, IconButton } from '../ui/Button';
import { Switch } from '../ui/Controls';
import { TintIcon } from '../ui/Money';
import { NumberPad, applyKey, type PadKey } from './NumberPad';
import { PickerGrid } from './PickerGrid';
import { useUI, type EntrySheet as EntrySheetRequest } from '../../state/ui';
import { useData } from '../../state/data';
import { useFmt, useSetting } from '../../state/settings';
import { addEntry, restoreEntry, saveCategory, trashEntry, updateEntry } from '../../db/repo';
import type { EntryType } from '../../db/types';
import { evaluate, hasOperator } from '../../lib/calc';
import { feedback } from '../../lib/feedback';
import { toast } from '../../state/toast';
import { friendlyDateTime, fromInputDateTime, toInputDateTime, addDays } from '../../lib/dates';
import { guessIcon, PALETTE } from '../../lib/icons';
import { matchNotes } from '../../lib/ledger';

type Panel = 'pad' | 'category' | 'account' | 'toAccount' | null;

const TINT: Record<EntryType, string> = {
  in: 'color-mix(in srgb, var(--in) 10%, transparent)',
  out: 'color-mix(in srgb, var(--out) 10%, transparent)',
  transfer: 'color-mix(in srgb, var(--transfer) 10%, transparent)',
};

function minorToExpr(minor: number): string {
  const v = minor / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

export function EntrySheet() {
  const request = useUI((s) => s.entry);
  const closeEntry = useUI((s) => s.closeEntry);
  // Keep rendering the last request while the sheet animates out.
  const last = useRef<EntrySheetRequest | null>(null);
  if (request) last.current = request;
  const shown = request ?? last.current;
  return (
    <Sheet open={!!request} onClose={closeEntry} size="full" dismissible tint={shown ? TINT[shown.type ?? 'out'] : undefined}>
      {shown && <EntryForm key={shown.openId} request={shown} />}
    </Sheet>
  );
}

function EntryForm({ request }: { request: EntrySheetRequest }) {
  const closeEntry = useUI((s) => s.closeEntry);
  const data = useData();
  const fmt = useFmt();
  const lastAccountId = useSetting('lastAccountId');

  const editing = request.editId ? data.entries.find((e) => e.id === request.editId) ?? data.trash.find((e) => e.id === request.editId) : undefined;
  // Default account: explicit request → last used in this app → account of the most recent entry → first account.
  const isActive = (id?: string | null) => !!id && data.activeAccounts.some((a) => a.id === id);
  const latestEntryAccount = data.ledger.rows[data.ledger.rows.length - 1]?.entry.accountId;
  const defaultAccount =
    request.accountId ?? (isActive(lastAccountId) ? lastAccountId! : isActive(latestEntryAccount) ? latestEntryAccount : data.activeAccounts[0]?.id) ?? '';

  const [type, setType] = useState<EntryType>(editing?.type ?? request.type ?? 'out');
  const [expr, setExpr] = useState(editing ? minorToExpr(editing.amount) : '');
  const [date, setDate] = useState<number>(editing?.date ?? request.date ?? Date.now());
  const [dateTouched, setDateTouched] = useState(!!editing || !!request.date);
  const [categoryId, setCategoryId] = useState<string | undefined>(editing?.categoryId);
  const [accountId, setAccountId] = useState<string>(editing?.accountId ?? defaultAccount);
  const [accountTouched, setAccountTouched] = useState(!!editing || !!request.accountId);
  const [toAccountId, setToAccountId] = useState<string | undefined>(editing?.toAccountId);
  const [note, setNote] = useState(editing?.note ?? '');
  const [verified, setVerified] = useState(!!editing?.verified);
  const [panel, setPanel] = useState<Panel>(editing ? null : 'pad');
  const [error, setError] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  const [noteFocused, setNoteFocused] = useState(false);
  const noteRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  // Keep the sheet tint in sync with the chosen type.
  useEffect(() => {
    useUI.setState((s) => (s.entry ? { entry: { ...s.entry, type } } : s));
  }, [type]);

  const amountValue = evaluate(expr);
  const amountMinor = amountValue !== null ? Math.round(amountValue * 100) : 0;
  const categories = data.categories.filter((c) => !c.archived && c.type === (type === 'in' ? 'in' : 'out'));
  const category = categoryId ? data.categoryById.get(categoryId) : undefined;
  const account = data.accountById.get(accountId);
  const toAccount = toAccountId ? data.accountById.get(toAccountId) : undefined;
  const suggestions = useMemo(() => (noteFocused ? matchNotes(data.noteIndex, note, type, 5) : []), [noteFocused, data.noteIndex, note, type]);

  const changeType = (t: EntryType) => {
    if (t === type) return;
    setType(t);
    setError(null);
    if (category && category.type !== t) setCategoryId(undefined);
  };

  const advance = (from: Panel) => {
    if (from === 'pad') {
      if (type === 'transfer') setPanel(toAccountId ? null : 'toAccount');
      else setPanel(categoryId ? null : 'category');
    } else if (from === 'category' || from === 'toAccount' || from === 'account') {
      setPanel(null);
      if (!note) window.setTimeout(() => noteRef.current?.focus(), 120);
    }
  };

  const onKey = (k: PadKey) => {
    setError(null);
    if (k === '=' || k === 'done') {
      const v = evaluate(expr);
      if (v !== null && hasOperator(expr)) setExpr(minorToExpr(Math.round(v * 100)));
      if (k === 'done') {
        if (!v || v <= 0) {
          setError('Enter an amount');
          feedback('error');
          return;
        }
        advance('pad');
      }
      return;
    }
    setExpr((e) => applyKey(e, k));
  };

  const validate = (): string | null => {
    if (!amountMinor || amountMinor <= 0) return 'Enter an amount greater than zero';
    if (!account) return 'Choose an account';
    if (type === 'transfer') {
      if (!toAccountId) return 'Choose the account to transfer to';
      if (toAccountId === accountId) return 'Choose two different accounts';
    } else if (!categoryId) return 'Choose a category';
    return null;
  };

  const save = async (another: boolean) => {
    const problem = validate();
    if (problem) {
      setError(problem);
      feedback('error');
      if (problem.includes('amount')) setPanel('pad');
      else if (problem.includes('category')) setPanel('category');
      else if (problem.includes('transfer to') || problem.includes('different')) setPanel('toAccount');
      return;
    }
    const when = dateTouched ? date : Date.now();
    const draft = {
      type,
      amount: amountMinor,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      categoryId: type === 'transfer' ? undefined : categoryId,
      note: note.trim(),
      date: when,
      verified,
    };
    if (editing) {
      await updateEntry(editing.id, draft);
      feedback('success');
      toast({ message: 'Changes saved', tone: 'success' });
      closeEntry();
      return;
    }
    await addEntry(draft);
    feedback(type);
    if (another) {
      setSavedCount((n) => n + 1);
      setExpr('');
      setCategoryId(undefined);
      setNote('');
      setError(null);
      if (!dateTouched) setDate(Date.now());
      setPanel('pad');
    } else {
      toast({
        message: `${type === 'in' ? 'Money in' : type === 'out' ? 'Money out' : 'Transfer'} saved · ${fmt.money(amountMinor, 'never')}`,
        tone: 'success',
      });
      closeEntry();
    }
  };

  const remove = async () => {
    if (!editing) return;
    await trashEntry(editing.id);
    feedback('delete');
    closeEntry();
    toast({
      message: 'Entry moved to Trash',
      action: {
        label: 'Undo',
        run: () => {
          void restoreEntry(editing.id);
          feedback('undo');
        },
      },
    });
  };

  const createCategory = async (name: string) => {
    const id = await saveCategory({ name, type: type === 'in' ? 'in' : 'out', icon: guessIcon(name), color: PALETTE[name.length % PALETTE.length] });
    setCategoryId(id);
    advance('category');
  };

  const pickSuggestion = (s: (typeof suggestions)[number]) => {
    setNote(s.note);
    if (s.categoryId && data.categoryById.get(s.categoryId)?.type === (type === 'in' ? 'in' : 'out')) setCategoryId(s.categoryId);
    if (!accountTouched && data.accountById.get(s.accountId) && !data.accountById.get(s.accountId)!.archived) setAccountId(s.accountId);
    if (type === 'transfer' && s.toAccountId) setToAccountId(s.toAccountId);
    setNoteFocused(false);
    noteRef.current?.blur();
  };

  const accountItems = data.activeAccounts.map((a) => ({
    id: a.id,
    label: a.name,
    icon: a.icon,
    color: a.color,
    sub: fmt.compact(data.ledger.byAccountNow.get(a.id) ?? 0),
  }));

  const amountColor = type === 'in' ? 'text-in' : type === 'out' ? 'text-out' : 'text-transfer';

  return (
    <div className="flex min-h-full flex-col">
      {/* Header */}
      <div className="flex items-center gap-2 pb-3">
        <h2 className="flex-1 font-serif text-[22px] font-semibold text-text">{editing ? 'Edit entry' : 'New entry'}</h2>
        <AnimatePresence>
          {savedCount > 0 && (
            <motion.span
              key={savedCount}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-1 rounded-full bg-in-soft px-2.5 py-1 text-[12.5px] font-semibold text-in"
              role="status"
            >
              <CheckCircle size={14} weight="fill" aria-hidden /> {savedCount} saved
            </motion.span>
          )}
        </AnimatePresence>
        {editing && (
          <IconButton label="Delete entry" onClick={remove} className="text-out hover:bg-out-soft hover:text-out">
            <Trash size={20} weight="duotone" />
          </IconButton>
        )}
        <IconButton label="Close" onClick={closeEntry} className="bg-surface-2">
          <X size={18} weight="bold" />
        </IconButton>
      </div>

      <Segmented<EntryType>
        label="Entry type"
        value={type}
        onChange={changeType}
        options={[
          { value: 'in', label: 'Money In', tone: 'in' },
          { value: 'out', label: 'Money Out', tone: 'out' },
          { value: 'transfer', label: 'Transfer', tone: 'transfer' },
        ]}
      />

      {/* Amount */}
      <button
        type="button"
        onClick={() => setPanel('pad')}
        className={`mt-4 flex flex-col items-center rounded-3xl px-4 py-4 transition-colors ${panel === 'pad' ? 'bg-surface-2' : 'hover:bg-surface-2'}`}
        aria-label={`Amount ${amountMinor ? fmt.money(amountMinor) : 'empty'}. Tap to edit.`}
      >
        <span className="h-5 text-[13px] text-text-3 tnum">{hasOperator(expr) ? expr : ' '}</span>
        <span className={`flex items-baseline gap-2 font-semibold tracking-[-0.02em] ${amountColor}`}>
          <span className="text-[20px] opacity-80">{fmt.symbol}</span>
          <span className="tnum text-[44px] leading-none">{amountMinor ? fmt.num(amountMinor) : '0'}</span>
          {panel === 'pad' && <span className="ml-0.5 h-9 w-[2px] animate-pulse self-center rounded bg-current opacity-60" aria-hidden />}
        </span>
      </button>

      {/* Fields */}
      <div className="mt-3 overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
        <FieldRow label="Date" onClick={() => (dateRef.current?.showPicker ? dateRef.current.showPicker() : dateRef.current?.focus())}>
          <span className="flex items-center gap-2 text-text">
            <CalendarBlank size={18} className="text-text-3" aria-hidden />
            <span className="text-[15px]">{friendlyDateTime(date)}</span>
          </span>
          <input
            ref={dateRef}
            type="datetime-local"
            aria-label="Date and time"
            value={toInputDateTime(date)}
            onChange={(e) => {
              const t = fromInputDateTime(e.target.value);
              if (t) {
                setDate(t);
                setDateTouched(true);
              }
            }}
            className="pointer-events-none absolute inset-0 opacity-0"
            tabIndex={-1}
          />
        </FieldRow>
        <div className="flex gap-1.5 px-4 pb-3">
          {[
            ['Now', 0],
            ['Yesterday', -1],
            ['2 days ago', -2],
          ].map(([label, d]) => (
            <button
              key={label as string}
              type="button"
              onClick={() => {
                const base = new Date();
                const t = d === 0 ? base.getTime() : addDays(new Date(base.getFullYear(), base.getMonth(), base.getDate(), 20, 0), d as number).getTime();
                setDate(t);
                setDateTouched(d !== 0);
              }}
              className="h-8 rounded-full bg-surface-2 px-3 text-[12.5px] font-medium text-text-2 hover:text-text"
            >
              {label}
            </button>
          ))}
        </div>

        {type === 'transfer' ? (
          <>
            <FieldRow label="From" active={panel === 'account'} onClick={() => setPanel('account')}>
              {account ? <Chip icon={account.icon} color={account.color} label={account.name} /> : <Placeholder>Choose account</Placeholder>}
            </FieldRow>
            <FieldRow label="To" active={panel === 'toAccount'} onClick={() => setPanel('toAccount')}>
              {toAccount ? <Chip icon={toAccount.icon} color={toAccount.color} label={toAccount.name} /> : <Placeholder>Choose account</Placeholder>}
            </FieldRow>
          </>
        ) : (
          <>
            <FieldRow label="Category" active={panel === 'category'} onClick={() => setPanel('category')}>
              {category ? <Chip icon={category.icon} color={category.color} label={category.name} /> : <Placeholder>Choose category</Placeholder>}
            </FieldRow>
            <FieldRow label="Account" active={panel === 'account'} onClick={() => setPanel('account')}>
              {account ? <Chip icon={account.icon} color={account.color} label={account.name} /> : <Placeholder>Choose account</Placeholder>}
            </FieldRow>
          </>
        )}

        <div className="relative border-t border-border px-4 py-1.5">
          <label className="flex min-h-[48px] items-center gap-3">
            <span className="w-[72px] shrink-0 text-[13px] font-medium text-text-3">Note</span>
            <NotePencil size={18} className="shrink-0 text-text-3" aria-hidden />
            <input
              ref={noteRef}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onFocus={() => {
                setNoteFocused(true);
                setPanel(null);
              }}
              onBlur={() => window.setTimeout(() => setNoteFocused(false), 150)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  noteRef.current?.blur();
                }
              }}
              placeholder="e.g. Chicken, Milk payment"
              maxLength={120}
              autoComplete="off"
              className="h-11 min-w-0 flex-1 bg-transparent text-[16px] text-text outline-none placeholder:text-text-3"
            />
          </label>
          <AnimatePresence>
            {suggestions.length > 0 && (
              <motion.ul
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mb-2 overflow-hidden rounded-2xl bg-surface-2 hairline"
                role="listbox"
                aria-label="Suggestions from past notes"
              >
                {suggestions.map((s) => {
                  const c = s.categoryId ? data.categoryById.get(s.categoryId) : undefined;
                  const a = data.accountById.get(s.accountId);
                  return (
                    <li key={s.note}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={false}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pickSuggestion(s)}
                        className="flex min-h-[48px] w-full items-center gap-3 px-3 text-left hover:bg-surface-3"
                      >
                        {c ? <TintIcon icon={c.icon} color={c.color} size={30} /> : <TintIcon icon="transfer" color="#7C9CF2" size={30} />}
                        <span className="flex-1 truncate text-[14.5px] text-text">{s.note}</span>
                        <span className="truncate text-[12px] text-text-3">
                          {c?.name}
                          {a ? ` · ${a.name}` : ''}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>

        {editing && (
          <div className="flex items-center gap-3 border-t border-border px-4 py-3">
            <SealCheck size={20} weight="duotone" className="text-in" aria-hidden />
            <span className="flex-1">
              <span className="block text-[15px] text-text">Verified with statement</span>
              <span className="block text-[12.5px] text-text-3">Tick when this entry matches your bank statement</span>
            </span>
            <Switch checked={verified} onChange={setVerified} label="Verified with statement" />
          </div>
        )}
      </div>

      <AnimatePresence>
        {error && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: [0, -6, 6, -3, 0] }}
            exit={{ opacity: 0 }}
            className="mt-3 rounded-xl bg-out-soft px-3.5 py-2.5 text-[13.5px] font-medium text-out"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      {editing && (
        <p className="mt-3 px-1 text-[12px] text-text-3">
          Added {friendlyDateTime(editing.createdAt)}
          {editing.updatedAt > editing.createdAt + 1000 ? ` · edited ${friendlyDateTime(editing.updatedAt)}` : ''}
          {editing.importKey ? ' · imported' : ''}
        </p>
      )}

      <div className="flex-1" />

      {/* Bottom panel: keypad / pickers / actions */}
      <div className="sticky bottom-0 -mx-5 mt-4 border-t border-border bg-[var(--glass)] px-5 pb-1 pt-3 backdrop-blur-xl">
        <AnimatePresence mode="wait" initial={false}>
          {panel === 'pad' && (
            <motion.div key="pad" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.16 }}>
              <NumberPad onKey={onKey} doneLabel={type === 'transfer' ? 'Next' : 'Next'} />
            </motion.div>
          )}
          {panel === 'category' && (
            <motion.div key="cat" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.16 }}>
              <PickerGrid
                title={type === 'in' ? 'Money in category' : 'Money out category'}
                items={categories.map((c) => ({ id: c.id, label: c.name, icon: c.icon, color: c.color }))}
                selectedId={categoryId}
                onPick={(id) => {
                  feedback('tap');
                  setCategoryId(id);
                  setError(null);
                  advance('category');
                }}
                onCreate={createCategory}
                createLabel="New category"
              />
            </motion.div>
          )}
          {(panel === 'account' || panel === 'toAccount') && (
            <motion.div key={panel} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.16 }}>
              <PickerGrid
                title={panel === 'toAccount' ? 'Transfer to' : type === 'transfer' ? 'Transfer from' : 'Account'}
                items={accountItems}
                selectedId={panel === 'toAccount' ? toAccountId : accountId}
                onPick={(id) => {
                  feedback('tap');
                  setError(null);
                  if (panel === 'toAccount') setToAccountId(id);
                  else {
                    setAccountId(id);
                    setAccountTouched(true);
                  }
                  advance(panel);
                }}
              />
            </motion.div>
          )}
          {panel === null && (
            <motion.div key="actions" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.16 }} className="flex gap-2.5">
              {editing ? (
                <Button variant="gold" size="lg" block onClick={() => void save(false)}>
                  Save changes
                </Button>
              ) : (
                <>
                  <Button variant="gold" size="lg" block onClick={() => void save(false)}>
                    Save
                  </Button>
                  <Button variant="outline" size="lg" className="shrink-0" onClick={() => void save(true)} aria-label="Save and add another" icon={<ArrowRight size={18} weight="bold" aria-hidden />}>
                    Save &amp; next
                  </Button>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        {panel !== null && panel !== 'pad' && (
          <button type="button" onClick={() => setPanel(null)} className="mt-2 h-10 w-full rounded-xl text-[13.5px] font-medium text-text-3 hover:text-text">
            Hide
          </button>
        )}
      </div>
    </div>
  );
}

function FieldRow({ label, children, onClick, active }: { label: string; children: ReactNode; onClick: () => void; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex min-h-[56px] w-full items-center gap-3 border-t border-border px-4 text-left transition-colors first:border-t-0 ${
        active ? 'bg-gold-soft' : 'hover:bg-surface-2'
      }`}
    >
      <span className="w-[72px] shrink-0 text-[13px] font-medium text-text-3">{label}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

function Chip({ icon, color, label }: { icon: string; color: string; label: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <TintIcon icon={icon} color={color} size={30} />
      <span className="truncate text-[15px] font-medium text-text">{label}</span>
    </span>
  );
}

function Placeholder({ children }: { children: ReactNode }) {
  return <span className="text-[15px] text-text-3">{children}</span>;
}
