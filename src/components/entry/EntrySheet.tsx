import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownLeft, ArrowRight, ArrowsLeftRight, ArrowUpRight, CalendarBlank, CaretDown, CheckCircle, NotePencil, SealCheck, Trash, X } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Sheet } from '../ui/Sheet';
import { Segmented } from '../ui/Segmented';
import { Button, IconButton } from '../ui/Button';
import { Switch } from '../ui/Controls';
import { TintIcon } from '../ui/Money';
import { NumberPad, applyKey, type PadKey } from './NumberPad';
import { PickerGrid } from './PickerGrid';
import { TypedAmount } from './TypedAmount';
import { useUI, type EntrySheet as EntrySheetRequest } from '../../state/ui';
import { useData } from '../../state/data';
import { useFmt, useSetting } from '../../state/settings';
import { addEntry, restoreEntry, saveCategory, trashEntry, updateEntry } from '../../db/repo';
import type { EntryType } from '../../db/types';
import { evaluate, hasOperator } from '../../lib/calc';
import { feedback } from '../../lib/feedback';
import { toast } from '../../state/toast';
import { coinMoment } from '../../state/coin';
import { friendlyDateTime, fromInputDateTime, toInputDateTime, addDays } from '../../lib/dates';
import { guessIcon, PALETTE } from '../../lib/icons';
import { matchNotes } from '../../lib/ledger';

type Panel = 'pad' | 'category' | 'account' | 'toAccount' | null;

const TINT: Record<EntryType, string> = {
  in: 'color-mix(in srgb, var(--in) 17%, transparent)',
  out: 'color-mix(in srgb, var(--out) 17%, transparent)',
  transfer: 'color-mix(in srgb, var(--transfer) 17%, transparent)',
};

const slide = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: 8 }, transition: { duration: 0.16 } } as const;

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
    coinMoment(type);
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
        message: `${type === 'in' ? 'Money in' : type === 'out' ? 'Money out' : 'Transfer'} saved`,
        detail: `${fmt.money(amountMinor, 'never')} · ${type === 'transfer' ? `${account?.name} to ${toAccount?.name}` : draft.note || category?.name}`,
        coin: type,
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
  // Show exactly what was typed ("12." and "12.5" too); a sum shows its result.
  const typed = (() => {
    if (hasOperator(expr)) return fmt.num(amountMinor);
    const [whole, decimals] = expr.split('.');
    return fmt.num(Number(whole || 0) * 100) + (decimals === undefined ? '' : `.${decimals}`);
  })();
  const openDatePicker = () => {
    if (dateRef.current?.showPicker) dateRef.current.showPicker();
    else dateRef.current?.focus();
  };

  return (
    <div className="relative flex min-h-full flex-col">
      {/* Header */}
      <div className="flex items-center gap-2 pb-3 pt-1 short:absolute short:right-0 short:top-1 short:z-10 short:p-0">
        <h2 className="flex-1 font-serif text-[23px] font-semibold text-text short:sr-only">{editing ? 'Edit entry' : 'New entry'}</h2>
        <AnimatePresence>
          {savedCount > 0 && (
            <motion.span
              key={savedCount}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-1 rounded-full bg-in-soft px-3 py-1.5 text-[13px] font-semibold text-in short:hidden"
              role="status"
            >
              <CheckCircle size={15} weight="fill" aria-hidden /> {savedCount} saved
            </motion.span>
          )}
        </AnimatePresence>
        {editing && (
          <IconButton label="Delete entry" onClick={remove} className="!text-out hover:bg-out-soft">
            <Trash size={21} weight="duotone" />
          </IconButton>
        )}
        <IconButton label="Close" onClick={closeEntry} className="bg-surface-2">
          <X size={18} weight="bold" />
        </IconButton>
      </div>

      <Segmented<EntryType>
        label="Entry type"
        className={editing ? 'short:mr-[104px]' : 'short:mr-14'}
        value={type}
        onChange={changeType}
        options={[
          { value: 'in', label: <TypeLabel icon={ArrowDownLeft} text="Money in" />, tone: 'in' },
          { value: 'out', label: <TypeLabel icon={ArrowUpRight} text="Money out" />, tone: 'out' },
          { value: 'transfer', label: <TypeLabel icon={ArrowsLeftRight} text="Transfer" />, tone: 'transfer' },
        ]}
      />

      {/* Amount */}
      <button
        type="button"
        onClick={() => setPanel('pad')}
        className="@container mt-1 flex flex-col items-center px-2 pb-4 pt-1 short:mt-0 short:pb-2 short:[--amount:36px]"
        aria-label={`Amount ${amountMinor ? fmt.money(amountMinor) : 'empty'}. Tap to edit.`}
      >
        <span className={`tnum h-[22px] text-[15px] text-text-3 ${hasOperator(expr) ? '' : 'short:hidden'}`}>{hasOperator(expr) ? expr : ' '}</span>
        <TypedAmount text={typed} symbol={fmt.symbol} empty={!expr} caret={panel === 'pad'} className={`transition-colors duration-300 ${amountColor}`} />
      </button>

      {/* Where it goes */}
      {type === 'transfer' ? (
        <div className="relative grid grid-cols-2 gap-2">
          <PickTile label="From" name={account?.name} icon={account?.icon} color={account?.color} active={panel === 'account'} onClick={() => setPanel('account')} />
          <PickTile label="To" name={toAccount?.name} icon={toAccount?.icon} color={toAccount?.color} active={panel === 'toAccount'} onClick={() => setPanel('toAccount')} />
          <span className="pointer-events-none absolute left-1/2 top-1/2 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[var(--sheet)] text-transfer hairline" aria-hidden>
            <ArrowRight size={14} weight="bold" />
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <PickTile label="Category" name={category?.name} icon={category?.icon} color={category?.color} active={panel === 'category'} onClick={() => setPanel('category')} />
          <PickTile label="Account" name={account?.name} icon={account?.icon} color={account?.color} active={panel === 'account'} onClick={() => setPanel('account')} />
        </div>
      )}

      <div className="mt-2 overflow-hidden rounded-[20px] bg-surface hairline">
        <div className="relative px-4 py-1">
          <label className="flex min-h-[48px] items-center gap-3">
            <NotePencil size={20} className="shrink-0 text-text-3" aria-hidden />
            <span className="sr-only">Note</span>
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
              placeholder="Note, e.g. Chicken or Milk payment"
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
                        className="flex min-h-[50px] w-full items-center gap-3 px-3 text-left hover:bg-surface-3"
                      >
                        {c ? <TintIcon icon={c.icon} color={c.color} size={32} /> : <TintIcon icon="transfer" color="#7C9CF2" size={32} />}
                        <span className="flex-1 truncate text-[15px] text-text">{s.note}</span>
                        <span className="truncate text-[13px] text-text-3">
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

        <div className="relative border-t border-border">
          <button type="button" onClick={openDatePicker} className="flex min-h-[48px] w-full items-center gap-3 px-4 text-left hover:bg-surface-2">
            <CalendarBlank size={20} className="shrink-0 text-text-3" aria-hidden />
            <span className="sr-only">Date: </span>
            <span className="flex-1 text-[15.5px] text-text">{friendlyDateTime(date)}</span>
            <CaretDown size={14} className="text-text-3" aria-hidden />
          </button>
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
          <div className="flex gap-2 px-4 pb-3 pt-0.5">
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
                className="hit relative h-9 rounded-full bg-surface-2 px-3.5 text-[13.5px] font-medium text-text-2 hairline hover:text-text"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {editing && (
          <div className="flex items-center gap-3 border-t border-border px-4 py-3">
            <SealCheck size={22} weight="duotone" className="shrink-0 text-in" aria-hidden />
            <span className="flex-1">
              <span className="block text-[15px] text-text">Verified with statement</span>
              <span className="block text-[13px] text-text-3">Tick when this entry matches your bank statement</span>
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
            className="mt-3 rounded-2xl bg-out-soft px-4 py-3 text-[14px] font-medium text-out"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      {editing && (
        <p className="mt-3 px-1 text-[13px] text-text-3">
          Added {friendlyDateTime(editing.createdAt)}
          {editing.updatedAt > editing.createdAt + 1000 ? ` · edited ${friendlyDateTime(editing.updatedAt)}` : ''}
          {editing.importKey ? ' · imported' : ''}
        </p>
      )}

      <div className="flex-1" />

      {/* Bottom panel: keypad / pickers / actions */}
      <div className="sticky bottom-0 -mx-[19px] mt-4 border-t border-border bg-[var(--sheet)] px-[19px] pb-1 pt-3">
        <AnimatePresence mode="wait" initial={false}>
          {panel === 'pad' && (
            <motion.div key="pad" {...slide}>
              <NumberPad onKey={onKey} doneLabel="Next" />
            </motion.div>
          )}
          {panel === 'category' && (
            <motion.div key="cat" {...slide}>
              <PickerGrid
                title={type === 'in' ? 'Where did it come from?' : 'What was it for?'}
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
            <motion.div key={panel} {...slide}>
              <PickerGrid
                title={panel === 'toAccount' ? 'Transfer to' : type === 'transfer' ? 'Transfer from' : 'Which account?'}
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
            <motion.div key="actions" {...slide} className="flex gap-2.5">
              {editing ? (
                <Button variant="gold" size="lg" block onClick={() => void save(false)}>
                  Save changes
                </Button>
              ) : (
                <>
                  <Button variant="gold" size="lg" block onClick={() => void save(false)}>
                    Save
                  </Button>
                  <Button variant="outline" size="lg" className="shrink-0" onClick={() => void save(true)} aria-label="Save and add another">
                    Save &amp; next
                    <ArrowRight size={18} weight="bold" aria-hidden />
                  </Button>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        {panel !== null && panel !== 'pad' && (
          <button type="button" onClick={() => setPanel(null)} className="mt-1 h-11 w-full rounded-xl text-[14px] font-medium text-text-3 hover:text-text">
            Hide
          </button>
        )}
      </div>
    </div>
  );
}

function TypeLabel({ icon: I, text }: { icon: typeof ArrowRight; text: string }) {
  return (
    <>
      <I size={15} weight="bold" className="max-[359px]:hidden" aria-hidden />
      {text}
    </>
  );
}

/** Shows the chosen category or account; tapping it opens the grid to change it. */
function PickTile({ label, name, icon, color, active, onClick }: { label: string; name?: string; icon?: string; color?: string; active: boolean; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      aria-expanded={active}
      className={`flex min-h-[66px] min-w-0 items-center gap-2.5 rounded-[20px] px-3 text-left transition-[background-color,box-shadow] duration-200 ${
        active ? 'bg-gold-soft shadow-[inset_0_0_0_1.5px_var(--gold)]' : 'bg-surface hairline hover:bg-surface-2'
      }`}
    >
      {name && icon && color ? <TintIcon icon={icon} color={color} size={38} /> : <span className="size-[38px] shrink-0 rounded-[13px] border-[1.5px] border-dashed border-border-strong" aria-hidden />}
      <span className="min-w-0 flex-1">
        <span className={`block text-[13px] ${active ? 'text-text-2' : 'text-text-3'}`}>{label}</span>
        <span className={`block truncate text-[15px] font-semibold ${name ? 'text-text' : 'text-gold'}`}>{name ?? 'Choose'}</span>
      </span>
    </motion.button>
  );
}
