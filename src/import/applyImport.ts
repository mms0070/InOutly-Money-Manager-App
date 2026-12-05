import { db, uid } from '../db/db';
import { buildImportPlan, materializeImport, parseMoneyManagerFile, type ImportPlan } from './moneyManager';

export interface ImportResult {
  imported: number;
  skipped: number;
  newAccounts: number;
  newCategories: number;
}

export async function planFromFile(file: Blob): Promise<ImportPlan> {
  const parsed = await parseMoneyManagerFile(file);
  if (!parsed.length) throw new Error('No entries were found in this file.');
  const [accounts, categories, entries] = await Promise.all([db.accounts.toArray(), db.categories.toArray(), db.entries.toArray()]);
  return buildImportPlan(parsed, { accounts, categories, entries });
}

/** Applies an import in ONE database transaction — on any error nothing is saved. */
export async function applyImport(plan: ImportPlan, overrides: Map<number, boolean>): Promise<ImportResult> {
  return db.transaction('rw', db.accounts, db.categories, db.entries, async () => {
    const categories = await db.categories.toArray();
    const m = materializeImport(plan, overrides, { categories }, uid);
    if (m.newAccounts.length) await db.accounts.bulkAdd(m.newAccounts);
    for (const [id, add] of m.openingAdds) {
      const acc = await db.accounts.get(id);
      if (acc) await db.accounts.update(id, { openingBalance: acc.openingBalance + add });
    }
    if (m.newCategories.length) await db.categories.bulkAdd(m.newCategories);
    if (m.entries.length) await db.entries.bulkAdd(m.entries);
    return {
      imported: m.entries.length,
      skipped: m.skipped,
      newAccounts: m.newAccounts.length,
      newCategories: m.newCategories.length,
    };
  });
}

/**
 * DEV ONLY: loads the developer's real Money Manager export (served by the Vite dev
 * server from the git-ignored `dev-data/` folder) on first run, so every screen can
 * be previewed with real data. Never runs in production builds.
 */
export async function loadDevSeedIfNeeded(): Promise<ImportResult | null> {
  if (!import.meta.env.DEV) return null;
  const flag = await db.settings.get('devSeeded');
  if (flag?.value) return null;
  if ((await db.entries.count()) > 0) {
    await db.settings.put({ key: 'devSeeded', value: true });
    return null;
  }
  const res = await fetch('/__dev/seed.xls', { cache: 'no-store' });
  if (!res.ok) return null;
  const plan = await planFromFile(await res.blob());
  const result = await applyImport(plan, new Map());
  await db.settings.put({ key: 'devSeeded', value: true });
  return result;
}
