export type EntryType = 'in' | 'out' | 'transfer';
export type CategoryType = 'in' | 'out';
export type AccountKind = 'cash' | 'bank' | 'wallet' | 'card' | 'other';

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  icon: string;
  color: string;
  /** Balance before the first entry, in minor units. */
  openingBalance: number;
  order: number;
  archived: boolean;
  createdAt: number;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  order: number;
  archived: boolean;
  createdAt: number;
}

export interface Entry {
  id: string;
  type: EntryType;
  /** Always positive, minor units. Direction comes from `type`. */
  amount: number;
  accountId: string;
  /** Transfers only: destination account. */
  toAccountId?: string;
  /** In/Out only. */
  categoryId?: string;
  note: string;
  /** Transaction date-time (ms). Decides ordering and balances. */
  date: number;
  /** Creation time (ms). Tie-breaker for entries with the same date-time. */
  createdAt: number;
  updatedAt: number;
  /** 0 = active; otherwise the time it was moved to Trash. */
  deletedAt: number;
  /** Ticked while reconciling against a statement. */
  verified?: boolean;
  /** Balance adjustment: affects balances but is excluded from In/Out reports. */
  adjustment?: boolean;
  /** Stable key for imported rows — prevents duplicates on re-import. */
  importKey?: string;
}

export interface Checkpoint {
  id: string;
  accountId: string;
  /** The statement balance applies at this moment (inclusive). */
  date: number;
  statementBalance: number;
  createdAt: number;
}

export interface BackupLog {
  id: string;
  at: number;
  target: 'drive' | 'device';
  trigger: 'manual' | 'scheduled';
  ok: boolean;
  message?: string;
  size?: number;
}

export interface SettingRow {
  key: string;
  value: unknown;
}

export type ThemeSetting = 'dark' | 'light' | 'system';

/** Layout of exported reports (PDF, Excel, CSV). Date, note and balance are always included. */
export interface ReportOptions {
  time: boolean;
  category: boolean;
  account: boolean;
  /** Two columns (In, Out) or one signed Amount column: green for money in, red for money out. */
  amounts: 'separate' | 'combined';
  order: 'newest' | 'oldest';
  show: 'all' | 'in' | 'out';
  /** Adds totals per category (PDF table, Excel sheet). */
  categoryTotals: boolean;
}

export const DEFAULT_REPORT_OPTIONS: ReportOptions = {
  time: false,
  category: true,
  account: true,
  amounts: 'separate',
  order: 'newest',
  show: 'all',
  categoryTotals: true,
};
export type BackupSchedule = 'off' | 'daily' | 'weekly' | 'monthly';

export interface Settings {
  currency: string;
  numberStyle: 'intl' | 'lakh';
  weekStartsOn: 0 | 1 | 6;
  theme: ThemeSetting;
  sounds: boolean;
  volume: number;
  haptics: boolean;
  backupSchedule: BackupSchedule;
  backupTime: string;
  backupKeep: number;
  backupWifiOnly: boolean;
  reportOptions: ReportOptions;
  /** Android: newest background-backup error already shown in the history. */
  nativeErrorSeenAt: number;
  lastAccountId: string | null;
  lastBackupAt: number | null;
  driveConnected: boolean;
  /** Email of the Google account Drive backups go to (shown on this phone only, never backed up). */
  driveAccount: string | null;
  devSeeded: boolean;
  onboarded: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  currency: 'PKR',
  numberStyle: 'intl',
  weekStartsOn: 1,
  theme: 'dark',
  sounds: true,
  volume: 0.6,
  haptics: true,
  backupSchedule: 'daily',
  backupTime: '21:00',
  backupKeep: 10,
  backupWifiOnly: false,
  reportOptions: DEFAULT_REPORT_OPTIONS,
  nativeErrorSeenAt: 0,
  lastAccountId: null,
  lastBackupAt: null,
  driveConnected: false,
  driveAccount: null,
  devSeeded: false,
  onboarded: false,
};
