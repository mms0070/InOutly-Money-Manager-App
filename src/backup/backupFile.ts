import { db } from '../db/db';
import type { Account, Category, Checkpoint, Entry, SettingRow } from '../db/types';

/** Full-fidelity backup format (also used for Google Drive). */
export interface BackupFile {
  app: 'InOutly';
  format: 1;
  exportedAt: number;
  accounts: Account[];
  categories: Category[];
  entries: Entry[];
  checkpoints: Checkpoint[];
  settings: SettingRow[];
}

// Device-specific or sensitive keys are never written to a backup.
const LOCAL_ONLY_SETTINGS = new Set(['driveConnected', 'driveAccount', 'devSeeded', 'lastBackupAt', 'nativeErrorSeenAt']);

export async function createBackup(): Promise<BackupFile> {
  const [accounts, categories, entries, checkpoints, settings] = await Promise.all([
    db.accounts.toArray(),
    db.categories.toArray(),
    db.entries.toArray(),
    db.checkpoints.toArray(),
    db.settings.toArray(),
  ]);
  return {
    app: 'InOutly',
    format: 1,
    exportedAt: Date.now(),
    accounts,
    categories,
    entries,
    checkpoints,
    settings: settings.filter((s) => !LOCAL_ONLY_SETTINGS.has(s.key)),
  };
}

export function parseBackup(text: string): BackupFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This is not a valid InOutly backup file.');
  }
  const b = data as Partial<BackupFile>;
  if (b?.app !== 'InOutly' || b.format !== 1 || !Array.isArray(b.entries) || !Array.isArray(b.accounts) || !Array.isArray(b.categories)) {
    throw new Error('This is not a valid InOutly backup file.');
  }
  return { checkpoints: [], settings: [], ...b } as BackupFile;
}

/** Replaces ALL local data with the backup, in one transaction. */
export async function restoreBackup(b: BackupFile): Promise<void> {
  await db.transaction('rw', [db.accounts, db.categories, db.entries, db.checkpoints, db.settings], async () => {
    const keep = (await db.settings.toArray()).filter((s) => LOCAL_ONLY_SETTINGS.has(s.key));
    await Promise.all([db.accounts.clear(), db.categories.clear(), db.entries.clear(), db.checkpoints.clear(), db.settings.clear()]);
    await db.accounts.bulkAdd(b.accounts);
    await db.categories.bulkAdd(b.categories);
    await db.entries.bulkAdd(b.entries);
    await db.checkpoints.bulkAdd(b.checkpoints ?? []);
    await db.settings.bulkPut([...b.settings.filter((s) => !LOCAL_ONLY_SETTINGS.has(s.key)), ...keep]);
  });
}

export function backupFileName(ts = Date.now()): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `inoutly-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.json`;
}
