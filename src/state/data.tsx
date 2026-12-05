import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { Account, Category, Entry } from '../db/types';
import { buildLedger, buildNoteIndex, type Ledger, type NoteSuggestion } from '../lib/ledger';

export interface AppData {
  accounts: Account[];
  activeAccounts: Account[];
  categories: Category[];
  entries: Entry[];
  trash: Entry[];
  ledger: Ledger;
  accountById: Map<string, Account>;
  categoryById: Map<string, Category>;
  noteIndex: NoteSuggestion[];
}

const DataContext = createContext<AppData | null>(null);

/** Loads everything once from the on-device DB and derives the ledger. Re-computes live on any change. */
export function DataProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const accounts = useLiveQuery(() => db.accounts.orderBy('order').toArray(), []);
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []);
  const all = useLiveQuery(() => db.entries.toArray(), []);

  const value = useMemo<AppData | null>(() => {
    if (!accounts || !categories || !all) return null;
    const entries = all.filter((e) => !e.deletedAt);
    return {
      accounts,
      activeAccounts: accounts.filter((a) => !a.archived),
      categories,
      entries,
      trash: all.filter((e) => e.deletedAt).sort((a, b) => b.deletedAt - a.deletedAt),
      ledger: buildLedger(entries, accounts),
      accountById: new Map(accounts.map((a) => [a.id, a])),
      categoryById: new Map(categories.map((c) => [c.id, c])),
      noteIndex: buildNoteIndex(entries),
    };
  }, [accounts, categories, all]);

  if (!value) return <>{fallback}</>;
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): AppData {
  const v = useContext(DataContext);
  if (!v) throw new Error('useData must be used inside <DataProvider>');
  return v;
}
