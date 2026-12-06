import { create } from 'zustand';
import type { EntryType } from '../db/types';

export type Tab = 'home' | 'book' | 'reports' | 'more';

export type Screen =
  | { name: 'accounts' }
  | { name: 'categories' }
  | { name: 'balance-check'; accountId?: string }
  | { name: 'backup' }
  | { name: 'drive' }
  | { name: 'import' }
  | { name: 'settings' }
  | { name: 'trash' }
  | { name: 'search' }
  | { name: 'about' };

export interface EntrySheet {
  /** Unique per opening, so every opening starts with a fresh form. */
  openId?: number;
  editId?: string;
  type?: EntryType;
  date?: number;
  accountId?: string;
}

export type BookView = 'daily' | 'calendar' | 'monthly';

let openSeq = 0;

function monthStart(ts = Date.now()): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

interface UIState {
  tab: Tab;
  stack: Screen[];
  entry: EntrySheet | null;
  bookView: BookView;
  bookMonth: number;
  /** null = all accounts */
  scope: string | null;
  focusDay: string | null;
  setTab: (tab: Tab) => void;
  push: (s: Screen) => void;
  popScreen: () => void;
  openEntry: (e?: EntrySheet) => void;
  closeEntry: () => void;
  setBookView: (v: BookView) => void;
  setBookMonth: (ts: number) => void;
  shiftMonth: (delta: number) => void;
  setScope: (id: string | null) => void;
  showDay: (dayKey: string, scope?: string | null) => void;
  clearFocusDay: () => void;
}

export const useUI = create<UIState>((set) => ({
  tab: 'home',
  stack: [],
  entry: null,
  bookView: 'daily',
  bookMonth: monthStart(),
  scope: null,
  focusDay: null,
  setTab: (tab) => set({ tab }),
  push: (s) => set((st) => ({ stack: [...st.stack, s] })),
  popScreen: () => set((st) => ({ stack: st.stack.slice(0, -1) })),
  openEntry: (e = {}) => set({ entry: { ...e, openId: ++openSeq } }),
  closeEntry: () => set({ entry: null }),
  setBookView: (bookView) => set({ bookView }),
  setBookMonth: (ts) => set({ bookMonth: monthStart(ts) }),
  shiftMonth: (delta) =>
    set((st) => {
      const d = new Date(st.bookMonth);
      return { bookMonth: new Date(d.getFullYear(), d.getMonth() + delta, 1).getTime() };
    }),
  setScope: (scope) => set({ scope }),
  showDay: (dayKey, scope) =>
    set((st) => {
      const [y, m] = dayKey.split('-').map(Number);
      return {
        tab: 'book',
        stack: [],
        bookView: 'daily',
        bookMonth: new Date(y, m - 1, 1).getTime(),
        focusDay: dayKey,
        scope: scope === undefined ? st.scope : scope,
      };
    }),
  clearFocusDay: () => set({ focusDay: null }),
}));
