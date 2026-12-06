import { registerPlugin } from '@capacitor/core';

/** Status of the native background backup (WorkManager), read when the app comes to the foreground. */
export interface NativeBackupStatus {
  connected: boolean;
  /** Email of the Google account Drive access was granted for (null for connections made by older app versions). */
  account?: string | null;
  scheduled: boolean;
  frequency: string;
  time: string;
  lastSuccessAt: number;
  lastAttemptAt: number;
  lastErrorAt: number;
  lastError?: string | null;
}

/** Bridge to android/app/src/main/java/com/musab/inoutly/backup/DriveBackupPlugin.java */
export interface DriveBackupPlugin {
  authorize(options: { interactive: boolean }): Promise<{ accessToken: string; expiresIn: number; email?: string | null }>;
  schedule(options: { frequency: string; time: string; keep: number; wifiOnly: boolean }): Promise<void>;
  runNow(): Promise<void>;
  markBackedUp(options: { at: number }): Promise<void>;
  /** Stops background backups and revokes Drive access for the account. */
  signOut(options?: { account?: string }): Promise<void>;
  getStatus(): Promise<NativeBackupStatus>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
}

export const DriveBackup = registerPlugin<DriveBackupPlugin>('DriveBackup');
