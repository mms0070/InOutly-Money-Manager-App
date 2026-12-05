import Dexie, { type EntityTable } from 'dexie';
import type { Account, BackupLog, Category, Checkpoint, Entry, SettingRow } from './types';

/**
 * On-device database (IndexedDB via Dexie). Works fully offline.
 * When wrapped for Android, this keeps working inside the WebView; the storage
 * layer can later be swapped to native SQLite behind the same repo functions.
 */
export class InOutlyDB extends Dexie {
  accounts!: EntityTable<Account, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  entries!: EntityTable<Entry, 'id'>;
  checkpoints!: EntityTable<Checkpoint, 'id'>;
  backups!: EntityTable<BackupLog, 'id'>;
  settings!: EntityTable<SettingRow, 'key'>;

  constructor() {
    super('inoutly');
    this.version(1).stores({
      accounts: 'id, order',
      categories: 'id, type, order',
      entries: 'id, date, accountId, toAccountId, categoryId, deletedAt, importKey',
      checkpoints: 'id, accountId, date',
      backups: 'id, at',
      settings: 'key',
    });
  }
}

export const db = new InOutlyDB();

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
