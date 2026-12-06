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

export type PeriodKind = 'day' | 'week' | 'last7' | 'last30' | 'month' | 'year' | 'custom';

export interface Period {
  kind: PeriodKind;
  start: number;
  end: number;
}

/** Rolling periods: the N days ending on the anchor day (today by default). */
const ROLLING: Partial<Record<PeriodKind, number>> = { last7: 7, last30: 30 };

export function periodFor(kind: Exclude<PeriodKind, 'custom'>, anchor: number, weekStartsOn: WeekStart): Period {
  switch (kind) {
    case 'day':
      return { kind, start: startOfDay(anchor).getTime(), end: endOfDay(anchor).getTime() };
    case 'week':
      return { kind, start: startOfWeek(anchor, { weekStartsOn }).getTime(), end: endOfWeek(anchor, { weekStartsOn }).getTime() };
    case 'last7':
    case 'last30':
      return { kind, start: startOfDay(addDays(anchor, -(ROLLING[kind]! - 1))).getTime(), end: endOfDay(anchor).getTime() };
    case 'month':
      return { kind, start: startOfMonth(anchor).getTime(), end: endOfMonth(anchor).getTime() };
    case 'year':
      return { kind, start: startOfYear(anchor).getTime(), end: endOfYear(anchor).getTime() };
  }
}

export function shiftPeriod(p: Period, delta: number, weekStartsOn: WeekStart): Period {
  if (p.kind === 'custom') {
    // Whole days, so daylight-saving changes can't drift the range.
    const days = Math.round((startOfDay(p.end).getTime() - startOfDay(p.start).getTime()) / 86_400_000) + 1;
    return { kind: 'custom', start: startOfDay(addDays(p.start, delta * days)).getTime(), end: endOfDay(addDays(p.end, delta * days)).getTime() };
  }
  const rolling = ROLLING[p.kind];
  const anchor = rolling
    ? addDays(p.end, delta * rolling)
    : p.kind === 'day'
      ? addDays(p.start, delta)
      : p.kind === 'week'
        ? addWeeks(p.start, delta)
        : p.kind === 'month'
          ? addMonths(p.start, delta)
          : addYears(p.start, delta);
  return periodFor(p.kind, anchor.getTime(), weekStartsOn);
}

function rangeLabel(start: number, end: number): string {
  if (isSameDay(start, end)) return format(start, 'd MMM yyyy');
  const sameYear = new Date(start).getFullYear() === new Date(end).getFullYear();
  return `${format(start, sameYear ? 'd MMM' : 'd MMM yyyy')} – ${format(end, 'd MMM yyyy')}`;
}

/** Short label for the period switcher, e.g. "December 2026" or "30 Nov – 6 Dec 2026". */
export function periodLabel(p: Period): string {
  switch (p.kind) {
    case 'day':
      return isToday(p.start) ? `Today, ${format(p.start, 'd MMM')}` : format(p.start, 'EEE, d MMM yyyy');
    case 'month':
      return format(p.start, 'MMMM yyyy');
    case 'year':
      return format(p.start, 'yyyy');
    default:
      return rangeLabel(p.start, p.end);
  }
}

/** Small line above a rolling period: "Last 7 days" when it ends today, otherwise "7 days". */
export function periodCaption(p: Period): string | null {
  const n = ROLLING[p.kind];
  if (!n) return null;
  return isToday(p.end) ? `Last ${n} days` : `${n} days`;
}

/** Full title for exported reports, e.g. "Last 30 days (7 Nov – 6 Dec 2026)". */
export function periodTitle(p: Period): string {
  const caption = periodCaption(p);
  return caption ? `${caption} (${rangeLabel(p.start, p.end)})` : p.kind === 'day' ? format(p.start, 'EEE, d MMM yyyy') : periodLabel(p);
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
