import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  endOfDay,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isSameDay,
  isToday,
  isYesterday,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from 'date-fns';

export type WeekStart = 0 | 1 | 6;

export function friendlyDay(ts: number): string {
  if (isToday(ts)) return 'Today';
  if (isYesterday(ts)) return 'Yesterday';
  return format(ts, 'EEE, d MMM yyyy');
}

export function friendlyDateTime(ts: number): string {
  return `${friendlyDay(ts)} · ${format(ts, 'h:mm a')}`;
}

export const toInputDateTime = (ts: number) => format(ts, "yyyy-MM-dd'T'HH:mm");
export const toInputDate = (ts: number) => format(ts, 'yyyy-MM-dd');
export const toInputTime = (ts: number) => format(ts, 'HH:mm');

export function fromInputDateTime(v: string): number | null {
  if (!v) return null;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? null : t;
}

/** "yyyy-MM-dd" → local midnight. */
export function fromInputDate(v: string): number | null {
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
}

export const monthLabel = (ts: number) => format(ts, 'MMMM yyyy');
export const shortMonth = (ts: number) => format(ts, 'MMM');

export type PeriodKind = 'day' | 'week' | 'month' | 'year' | 'custom';

export interface Period {
  kind: PeriodKind;
  start: number;
  end: number;
}

export function periodFor(kind: Exclude<PeriodKind, 'custom'>, anchor: number, weekStartsOn: WeekStart): Period {
  switch (kind) {
    case 'day':
      return { kind, start: startOfDay(anchor).getTime(), end: endOfDay(anchor).getTime() };
    case 'week':
      return { kind, start: startOfWeek(anchor, { weekStartsOn }).getTime(), end: endOfWeek(anchor, { weekStartsOn }).getTime() };
    case 'month':
      return { kind, start: startOfMonth(anchor).getTime(), end: endOfMonth(anchor).getTime() };
    case 'year':
      return { kind, start: startOfYear(anchor).getTime(), end: endOfYear(anchor).getTime() };
  }
}

export function shiftPeriod(p: Period, delta: number, weekStartsOn: WeekStart): Period {
  if (p.kind === 'custom') {
    const len = p.end - p.start + 1;
    return { kind: 'custom', start: p.start + delta * len, end: p.end + delta * len };
  }
  const anchor =
    p.kind === 'day'
      ? addDays(p.start, delta)
      : p.kind === 'week'
        ? addWeeks(p.start, delta)
        : p.kind === 'month'
          ? addMonths(p.start, delta)
          : addYears(p.start, delta);
  return periodFor(p.kind, anchor.getTime(), weekStartsOn);
}

export function periodLabel(p: Period): string {
  switch (p.kind) {
    case 'day':
      return isToday(p.start) ? `Today, ${format(p.start, 'd MMM')}` : format(p.start, 'EEE, d MMM yyyy');
    case 'week':
      return `${format(p.start, 'd MMM')} – ${format(p.end, 'd MMM yyyy')}`;
    case 'month':
      return format(p.start, 'MMMM yyyy');
    case 'year':
      return format(p.start, 'yyyy');
    case 'custom':
      return isSameDay(p.start, p.end) ? format(p.start, 'd MMM yyyy') : `${format(p.start, 'd MMM')} – ${format(p.end, 'd MMM yyyy')}`;
  }
}

/** Weeks overlapping a month, clipped to the month. Newest first. */
export function weeksOfMonth(monthTs: number, weekStartsOn: WeekStart): { start: number; end: number }[] {
  const mStart = startOfMonth(monthTs).getTime();
  const mEnd = endOfMonth(monthTs).getTime();
  const out: { start: number; end: number }[] = [];
  let ws = startOfWeek(mStart, { weekStartsOn }).getTime();
  while (ws <= mEnd) {
    const we = endOfWeek(ws, { weekStartsOn }).getTime();
    out.push({ start: Math.max(ws, mStart), end: Math.min(we, mEnd) });
    ws = addWeeks(ws, 1).getTime();
  }
  return out.reverse();
}

export { format, startOfMonth, endOfMonth, startOfDay, endOfDay, addDays, addMonths, isToday, isSameDay };
