import { db, uid } from './db';
import { defaultAccounts, defaultCategories } from './defaults';
import type { Account, Category, Checkpoint, Entry, Settings, SettingRow } from './types';
import { DEFAULT_SETTINGS } from './types';

/* ----------------------------- bootstrap ----------------------------- */

/** Creates default accounts and categories on first launch. Safe to call repeatedly. */
export async function ensureSeeded(): Promise<void> {
  await db.transaction('rw', db.accounts, db.categories, async () => {
    if ((await db.accounts.count()) === 0) await db.accounts.bulkAdd(defaultAccounts());
    if ((await db.categories.count()) === 0) await db.categories.bulkAdd(defaultCategories());
  });
}

/* ------------------------------ settings ----------------------------- */

export async function loadSettings(): Promise<Settings> {
  const rows = await db.settings.toArray();
  const s: Settings = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if (r.key in s) (s as unknown as Record<string, unknown>)[r.key] = r.value;
  }
  return s;
}

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await db.settings.put({ key, value } as SettingRow);
}

/* ------------------------------- entries ----------------------------- */

export type EntryDraft = Omit<Entry, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>;

export async function addEntry(draft: EntryDraft): Promise<Entry> {
  const now = Date.now();
  const entry: Entry = { ...draft, id: uid(), createdAt: now, updatedAt: now, deletedAt: 0 };
  await db.entries.add(entry);
  await saveSetting('lastAccountId', draft.accountId);
  return entry;
}

export async function updateEntry(id: string, patch: Partial<EntryDraft>): Promise<void> {
  await db.entries.update(id, { ...patch, updatedAt: Date.now() });
}

export async function trashEntry(id: string): Promise<void> {
  await db.entries.update(id, { deletedAt: Date.now() });
}

export async function restoreEntry(id: string): Promise<void> {
  await db.entries.update(id, { deletedAt: 0 });
}

export async function deleteForever(ids: string[]): Promise<void> {
  await db.entries.bulkDelete(ids);
}

export async function setVerified(id: string, verified: boolean): Promise<void> {
  await db.entries.update(id, { verified });
}

/* ------------------------------ accounts ----------------------------- */

export async function saveAccount(acc: Partial<Account> & { name: string }): Promise<string> {
  if (acc.id) {
    await db.accounts.update(acc.id, acc);
    return acc.id;
  }
  const count = await db.accounts.count();
  const id = uid();
  await db.accounts.add({
    id,
    name: acc.name,
    kind: acc.kind ?? 'other',
    icon: acc.icon ?? 'wallet',
    color: acc.color ?? '#E2B85C',
    openingBalance: acc.openingBalance ?? 0,
    order: count,
    archived: false,
    createdAt: Date.now(),
  });
  return id;
}

/* ----------------------------- categories ---------------------------- */

export async function saveCategory(cat: Partial<Category> & { name: string; type: Category['type'] }): Promise<string> {
  if (cat.id) {
    await db.categories.update(cat.id, cat);
    return cat.id;
  }
  const count = await db.categories.where('type').equals(cat.type).count();
  const id = uid();
  await db.categories.add({
    id,
    name: cat.name,
    type: cat.type,
    icon: cat.icon ?? 'other',
    color: cat.color ?? '#9A9488',
    order: count,
    archived: false,
    createdAt: Date.now(),
  });
  return id;
}

/* ----------------------------- checkpoints --------------------------- */

export async function addCheckpoint(cp: Omit<Checkpoint, 'id' | 'createdAt'>): Promise<void> {
  await db.checkpoints.add({ ...cp, id: uid(), createdAt: Date.now() });
}

export async function deleteCheckpoint(id: string): Promise<void> {
  await db.checkpoints.delete(id);
}

/* -------------------------------- reset ------------------------------ */

export async function deleteAllEntries(): Promise<void> {
  await db.transaction('rw', db.entries, db.checkpoints, async () => {
    await db.entries.clear();
    await db.checkpoints.clear();
  });
}

export async function completeReset(): Promise<void> {
  await db.transaction('rw', [db.entries, db.checkpoints, db.accounts, db.categories, db.backups, db.settings], async () => {
    await Promise.all([db.entries.clear(), db.checkpoints.clear(), db.accounts.clear(), db.categories.clear(), db.backups.clear()]);
    // Keep the dev-seed flag so a reset doesn't silently re-import test data.
    const devSeeded = await db.settings.get('devSeeded');
    await db.settings.clear();
    if (devSeeded) await db.settings.put(devSeeded);
  });
  await ensureSeeded();
}
