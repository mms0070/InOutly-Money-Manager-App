import { registerPlugin } from '@capacitor/core';

/** Status of the native background backup (WorkManager), read when the app comes to the foreground. */
export interface NativeBackupStatus {
  connected: boolean;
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
  authorize(options: { interactive: boolean }): Promise<{ accessToken: string; expiresIn: number }>;
  schedule(options: { frequency: string; time: string; keep: number; wifiOnly: boolean }): Promise<void>;
  runNow(): Promise<void>;
  markBackedUp(options: { at: number }): Promise<void>;
  signOut(): Promise<void>;
  getStatus(): Promise<NativeBackupStatus>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
}

export const DriveBackup = registerPlugin<DriveBackupPlugin>('DriveBackup');
