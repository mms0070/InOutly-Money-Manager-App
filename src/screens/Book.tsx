import { AnimatePresence, motion } from 'motion/react';
import { BookOpenText, CaretDown, CaretLeft, CaretRight, MagnifyingGlass, Plus } from '@phosphor-icons/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { IconButton, Button } from '../components/ui/Button';
import { Segmented } from '../components/ui/Segmented';
import { EmptyState } from '../components/ui/Controls';
import { ScopeChips } from '../components/ledger/ScopeChips';
import { SummaryBar } from '../components/ledger/SummaryBar';
import { DayBlock } from '../components/ledger/DayBlock';
import { useUI, type BookView } from '../state/ui';
import { useData } from '../state/data';
import { useFmt, useSetting } from '../state/settings';
import { db } from '../db/db';
import type { Checkpoint } from '../db/types';
import { dayKey, groupDays, summarize, type AccountScope, type DayGroup } from '../lib/ledger';
import { endOfMonth, format, monthLabel, startOfMonth, weeksOfMonth, isToday } from '../lib/dates';
import { spring } from '../lib/motion';
import { SlideSwap } from '../components/ui/SlideSwap';

export function BookScreen() {
  const view = useUI((s) => s.bookView);
  const setView = useUI((s) => s.setBookView);
  const push = useUI((s) => s.push);

  return (
    <div className="pb-36">
      <TopBar
        title="Book"
        actions={
          <IconButton label="Search entries" onClick={() => push({ name: 'search' })}>
            <MagnifyingGlass size={22} weight="bold" />
          </IconButton>
        }
      />
      <div className="space-y-3 px-5 pt-1">
        <Segmented<BookView>
          label="Book view"
          value={view}
          onChange={setView}
          options={[
            { value: 'daily', label: 'Daily' },
            { value: 'calendar', label: 'Calendar' },
            { value: 'monthly', label: 'Monthly' },
          ]}
        />
        <ScopeChips />
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          {view === 'daily' && <DailyView />}
          {view === 'calendar' && <CalendarView />}
          {view === 'monthly' && <MonthlyView />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function MonthSwitcher() {
  const month = useUI((s) => s.bookMonth);
  const shift = useUI((s) => s.shiftMonth);
  const isCurrent = startOfMonth(Date.now()).getTime() === month;
  return (
    <div className="flex items-center justify-between">
      <IconButton label="Previous month" onClick={() => shift(-1)}>
        <CaretLeft size={20} weight="bold" />
      </IconButton>
      <SlideSwap id={month}>
        <h2 className="font-serif text-[20px] font-semibold text-text">{monthLabel(month)}</h2>
      </SlideSwap>
      <IconButton label="Next month" onClick={() => shift(1)} disabled={isCurrent} className="disabled:opacity-30">
        <CaretRight size={20} weight="bold" />
      </IconButton>
    </div>
  );
}

function useMonthSummary() {
  const { ledger } = useData();
  const month = useUI((s) => s.bookMonth);
  const scope = useUI((s) => s.scope);
  return useMemo(() => summarize(ledger, month, endOfMonth(month).getTime(), scope), [ledger, month, scope]);
}

function useCheckpoints() {
  return useLiveQuery(() => db.checkpoints.toArray(), []) ?? [];
}

/* -------------------------------- Daily ------------------------------- */

function DailyView() {
  const { ledger } = useData();
  const month = useUI((s) => s.bookMonth);
  const scope = useUI((s) => s.scope);
  const openEntry = useUI((s) => s.openEntry);
  const summary = useMonthSummary();
  const checkpoints = useCheckpoints();

  const days = useMemo(() => groupDays(ledger, month, endOfMonth(month).getTime(), scope), [ledger, month, scope]);
  const cpsByDay = useMemo(() => {
    const m = new Map<string, typeof checkpoints>();
    for (const c of checkpoints) {
      if (scope !== null && c.accountId !== scope) continue;
      const k = dayKey(c.date);
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    return m;
  }, [checkpoints, scope]);

  return (
    <div className="space-y-3 px-5 pt-3">
      <MonthSwitcher />
      <SummaryBar inAmt={summary.in} outAmt={summary.out} balance={summary.closing} balanceLabel="Closing" />
      {days.length === 0 && (
        <EmptyState
          icon={<BookOpenText size={30} weight="duotone" />}
          title={`No entries in ${format(month, 'MMMM')}`}
          body="Entries you add for this month will appear here, newest first, with the balance after each one."
          action={
            <Button variant="gold" icon={<Plus size={18} weight="bold" />} onClick={() => openEntry()}>
              Add entry
            </Button>
          }
        />
      )}
      <DayList key={`${month} ${scope}`} days={days} scope={scope} checkpoints={cpsByDay} />
    </div>
  );
}

/** Enough days to fill the tallest screen. */
function firstDays(days: DayGroup[]): DayGroup[] {
  let rows = 0;
  const n = days.findIndex((d) => (rows += d.rows.length) >= 12);
  return n < 0 ? days : days.slice(0, n + 1);
}

/** The days of a month. The first few appear at once and the rest right behind them, so a busy month opens without a pause. */
function DayList({ days, scope, checkpoints }: { days: DayGroup[]; scope: AccountScope; checkpoints: Map<string, Checkpoint[]> }) {
  const focusDay = useUI((s) => s.focusDay);
  const clearFocusDay = useUI((s) => s.clearFocusDay);
  const [start] = useState(() => firstDays(days));
  const shown = useDeferredValue(days, start);
  const list = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    if (!focusDay) return;
    const el = list.current?.querySelector(`[data-day="${focusDay}"]`);
    if (!el) {
      // Still on its way, unless the list is complete: then that day has no entries, so show the top of the month.
      if (shown === days) {
        window.scrollTo({ top: 0 });
        clearFocusDay();
      }
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setFlash(focusDay);
    clearFocusDay();
  }, [focusDay, shown, days, clearFocusDay]);

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 1600);
    return () => window.clearTimeout(t);
  }, [flash]);

  return (
    <div ref={list} className="space-y-3">
      {shown.map((g, i) => (
        <DayBlock key={g.key} index={i} group={g} scope={scope} checkpoints={checkpoints.get(g.key)} highlight={flash === g.key} />
      ))}
    </div>
  );
}

/* ------------------------------- Calendar ----------------------------- */

const isWeekend = (weekday: number) => weekday === 0 || weekday === 6;

function CalendarView() {
  const { ledger } = useData();
  const fmt = useFmt();
  const month = useUI((s) => s.bookMonth);
  const scope = useUI((s) => s.scope);
  const weekStartsOn = useSetting('weekStartsOn');
  const summary = useMonthSummary();
  const checkpoints = useCheckpoints();
  const days = useMemo(() => groupDays(ledger, month, endOfMonth(month).getTime(), scope), [ledger, month, scope]);
  const byKey = useMemo(() => new Map(days.map((d) => [d.key, d])), [days]);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    // Default selection: today if in this month, else latest day with entries.
    const todayKey = dayKey(Date.now());
    setSelected(byKey.has(todayKey) || todayKey.startsWith(format(month, 'yyyy-MM')) ? todayKey : (days[0]?.key ?? null));
  }, [month]); // eslint-disable-line react-hooks/exhaustive-deps

  const first = new Date(month);
  const lead = (first.getDay() - weekStartsOn + 7) % 7;
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weekdayLabels = Array.from({ length: 7 }, (_, i) => format(new Date(2023, 0, 1 + ((weekStartsOn + i) % 7)), 'EEEEE'));
  const sel = selected ? byKey.get(selected) : undefined;
  // Whole rupees are enough in the small cells; the day below shows exact figures.
  const short = (minor: number) => fmt.compact(Math.round(minor / 100) * 100);

  return (
    <div className="space-y-3 px-5 pt-3">
      <MonthSwitcher />
      <SummaryBar inAmt={summary.in} outAmt={summary.out} balance={summary.closing} balanceLabel="Closing" />
      <div className="card overflow-hidden p-2.5">
        <div className="grid grid-cols-7 pb-1">
          {weekdayLabels.map((w, i) => (
            <span key={i} className={`py-1.5 text-center text-[12.5px] font-semibold ${isWeekend((weekStartsOn + i) % 7) ? 'text-gold' : 'text-text-3'}`} aria-hidden>
              {w}
            </span>
          ))}
        </div>
        <SlideSwap id={month} className="grid grid-cols-7 gap-1">
          {cells.map((d, i) => {
            if (!d) return <span key={i} aria-hidden />;
            const ts = new Date(first.getFullYear(), first.getMonth(), d).getTime();
            const key = dayKey(ts);
            const g = byKey.get(key);
            const active = key === selected;
            const today = isToday(ts);
            return (
              <motion.button
                key={i}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setSelected(key)}
                aria-label={`${format(ts, 'd MMMM')}${g ? `, in ${fmt.money(g.in)}, out ${fmt.money(g.out)}` : ', no entries'}`}
                aria-pressed={active}
                className={`relative flex min-h-[64px] flex-col items-center rounded-[14px] px-0.5 pb-1 pt-1.5 transition-colors ${g ? 'bg-surface-2 hover:bg-surface-3' : 'hover:bg-surface-2'}`}
              >
                {active && <motion.span layoutId="calendar-day" className="absolute inset-0 rounded-[14px] bg-gold-soft shadow-[inset_0_0_0_1.5px_var(--gold)]" transition={spring.pop} aria-hidden />}
                <span
                  className={`tnum relative grid size-6 place-items-center rounded-full text-[14px] font-semibold ${
                    today ? 'gold-fill' : isWeekend(new Date(ts).getDay()) ? 'text-gold' : g ? 'text-text' : 'text-text-3'
                  }`}
                >
                  {d}
                </span>
                {g && g.in > 0 && <span className="calendar-sum tnum relative mt-0.5 text-in">{short(g.in)}</span>}
                {g && g.out > 0 && <span className="calendar-sum tnum relative text-out">{short(g.out)}</span>}
              </motion.button>
            );
          })}
        </SlideSwap>
      </div>
      <AnimatePresence mode="wait">
        {sel ? (
          <motion.div key={sel.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <DayBlock group={sel} scope={scope} checkpoints={checkpoints.filter((c) => dayKey(c.date) === sel.key && (scope === null || c.accountId === scope))} />
          </motion.div>
        ) : (
          selected && (
            <motion.p key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-6 text-center text-[14.5px] text-text-3">
              No entries on {format(new Date(selected + 'T00:00:00'), 'EEEE, d MMMM')}
            </motion.p>
          )
        )}
      </AnimatePresence>
    </div>
  );
}

/* -------------------------------- Monthly ----------------------------- */

function MonthlyView() {
  const { ledger } = useData();
  const fmt = useFmt();
  const scope = useUI((s) => s.scope);
  const showDay = useUI((s) => s.showDay);
  const weekStartsOn = useSetting('weekStartsOn');
  const [year, setYear] = useState(new Date().getFullYear());
  const [open, setOpen] = useState<number | null>(startOfMonth(Date.now()).getTime());
  const signed = (minor: number) => `${minor < 0 ? '−' : ''}${fmt.num(minor)}`;
  const firstYear = ledger.rows.length ? new Date(ledger.rows[0].entry.date).getFullYear() : year;
  const now = Date.now();

  const months = useMemo(() => {
    const out = [];
    for (let m = 11; m >= 0; m--) {
      const start = new Date(year, m, 1).getTime();
      if (start > now) continue;
      const end = endOfMonth(start).getTime();
      const s = summarize(ledger, start, end, scope);
      out.push({ start, end, s });
    }
    return out;
  }, [ledger, year, scope, now]);

  const yearSummary = useMemo(() => summarize(ledger, new Date(year, 0, 1).getTime(), new Date(year, 11, 31, 23, 59, 59, 999).getTime(), scope), [ledger, year, scope]);

  return (
    <div className="space-y-3 px-5 pt-3">
      <div className="flex items-center justify-between">
        <IconButton label="Previous year" onClick={() => setYear((y) => y - 1)} disabled={year <= firstYear} className="disabled:opacity-30">
          <CaretLeft size={20} weight="bold" />
        </IconButton>
        <SlideSwap id={year}>
          <h2 className="tnum font-serif text-[20px] font-semibold text-text">{year}</h2>
        </SlideSwap>
        <IconButton label="Next year" onClick={() => setYear((y) => y + 1)} disabled={year >= new Date().getFullYear()} className="disabled:opacity-30">
          <CaretRight size={20} weight="bold" />
        </IconButton>
      </div>
      <SummaryBar inAmt={yearSummary.in} outAmt={yearSummary.out} balance={yearSummary.closing} balanceLabel="Closing" />
      <div className="card overflow-hidden">
        {months.map(({ start, s }, i) => {
          const expanded = open === start;
          const empty = s.count === 0;
          return (
            <div key={start} className={i ? 'border-t border-border' : ''}>
              <button
                type="button"
                onClick={() => setOpen(expanded ? null : start)}
                aria-expanded={expanded}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-2"
              >
                <span className="w-[64px] shrink-0">
                  <span className="block font-serif text-[18px] font-semibold text-text">{format(start, 'MMM')}</span>
                  <span className="block whitespace-nowrap text-[12.5px] text-text-3">{empty ? 'No entries' : `${s.count} entries`}</span>
                </span>
                <span className="flex flex-1 flex-col items-end gap-0.5 text-[14px] font-medium">
                  <span className="tnum text-in">{fmt.plus(s.in)}</span>
                  <span className="tnum text-out">{fmt.minus(s.out)}</span>
                </span>
                <span className="flex min-w-[96px] flex-col items-end gap-0.5">
                  <span className="text-[12.5px] text-text-3">Closing</span>
                  <span className="tnum text-[14.5px] font-semibold text-text">{signed(s.closing)}</span>
                </span>
                <motion.span animate={{ rotate: expanded ? 180 : 0 }} className="text-text-3">
                  <CaretDown size={16} aria-hidden />
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring.soft} className="overflow-hidden bg-surface-2">
                    {weeksOfMonth(start, weekStartsOn)
                      .filter((w) => w.start <= now)
                      .map((w) => {
                        const ws = summarize(ledger, w.start, w.end, scope);
                        const thisWeek = now >= w.start && now <= w.end;
                        return (
                          <button
                            key={w.start}
                            type="button"
                            onClick={() => showDay(dayKey(Math.min(w.end, now)))}
                            className={`flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left hover:bg-surface-3 ${thisWeek ? 'bg-gold-soft' : ''}`}
                          >
                            <span className="tnum w-[88px] shrink-0 text-[13.5px] text-text-2">
                              {format(w.start, format(w.start, 'M') === format(w.end, 'M') ? 'd' : 'd MMM')} – {format(w.end, 'd MMM')}
                            </span>
                            <span className="flex flex-1 flex-col items-end text-[13px]">
                              <span className="tnum text-in">{fmt.plus(ws.in)}</span>
                              <span className="tnum text-out">{fmt.minus(ws.out)}</span>
                            </span>
                            <span className="tnum min-w-[88px] text-right text-[13.5px] font-semibold text-text">{signed(ws.closing)}</span>
                            <span className="w-4" />
                          </button>
                        );
                      })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
}
