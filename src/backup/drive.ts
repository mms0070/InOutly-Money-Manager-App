/**
 * Google Drive backup (web build).
 *
 * Uses Google Identity Services for an access token with the non-sensitive
 * `drive.appdata` scope: backups live in a hidden app-only folder in the user's
 * own Drive. Requires `VITE_GOOGLE_CLIENT_ID` (a Google Cloud OAuth client).
 *
 * On Android the same functions will be backed by native Google sign-in and a
 * WorkManager job so scheduled backups run even when the app is closed.
 */

import { isNative } from '../native/platform';
import { DriveBackup } from '../native/driveBackup';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

export interface DriveFile {
  id: string;
  name: string;
  size?: string;
  createdTime: string;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface GisTokenClient {
  requestAccessToken: (o?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (cfg: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }) => GisTokenClient;
          revoke: (token: string, cb?: () => void) => void;
        };
      };
    };
  }
}

let token: { value: string; expiresAt: number } | null = null;

/** Android uses native Google sign-in (configured in Google Cloud by package name + SHA-1). */
export function isDriveConfigured(): boolean {
  return isNative || !!CLIENT_ID;
}

export function hasValidToken(): boolean {
  return !!token && token.expiresAt > Date.now() + 60_000;
}

let gisLoading: Promise<void> | null = null;
function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gisLoading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gisLoading = null;
      reject(new Error('Could not reach Google. Check your internet connection.'));
    };
    document.head.appendChild(s);
  });
  return gisLoading;
}

/**
 * Signs in (or refreshes the token). Must be called from a user tap the first time.
 * Resolves with the Google account's email when the sign-in reports it.
 */
export async function connectDrive(interactive = true): Promise<string | null> {
  if (isNative) {
    try {
      const r = await DriveBackup.authorize({ interactive });
      token = { value: r.accessToken, expiresAt: Date.now() + r.expiresIn * 1000 };
      return r.email || null;
    } catch (e) {
      throw new Error((e as Error).message || 'Google sign-in failed.');
    }
  }
  if (!CLIENT_ID) throw new Error('Google Drive is not set up for this build yet.');
  await loadGis();
  await new Promise<void>((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error('Google sign-in was cancelled.'));
        token = { value: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 };
        resolve();
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Google sign-in was cancelled.' : 'Google sign-in failed.')),
    });
    client.requestAccessToken({ prompt: interactive ? 'consent' : '' });
  });
  return null;
}

/** Signs out: stops background backups and revokes InOutly's Drive access. Backups on Drive stay. */
export async function disconnectDrive(account?: string | null): Promise<void> {
  const current = token;
  token = null;
  if (isNative) await DriveBackup.signOut(account ? { account } : undefined).catch(() => undefined);
  else if (current && window.google) window.google.accounts.oauth2.revoke(current.value);
}

/** Email of the connected Google account (Drive's about endpoint accepts the drive.appdata scope). */
export async function fetchAccountEmail(): Promise<string | null> {
  const res = await api('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)');
  const body = (await res.json()) as { user?: { emailAddress?: string } };
  return body.user?.emailAddress ?? null;
}

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  if (!hasValidToken()) throw new Error('Please reconnect Google Drive.');
  const res = await fetch(path, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token!.value}` } });
  if (res.status === 401) {
    token = null;
    throw new Error('Google session expired. Please reconnect.');
  }
  if (!res.ok) throw new Error(`Google Drive error (${res.status}).`);
  return res;
}

export async function uploadBackup(name: string, json: string): Promise<DriveFile> {
  const boundary = `inoutly${Math.random().toString(36).slice(2)}`;
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' }) +
    `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${boundary}--`;
  const res = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  return res.json();
}

export async function listBackups(): Promise<DriveFile[]> {
  const res = await api('https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&orderBy=createdTime%20desc&pageSize=100&fields=files(id,name,size,createdTime)');
  return ((await res.json()) as { files: DriveFile[] }).files ?? [];
}

export async function downloadBackup(id: string): Promise<string> {
  const res = await api(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`);
  return res.text();
}

export async function pruneBackups(keep: number): Promise<void> {
  const files = await listBackups();
  for (const f of files.slice(keep)) {
    await api(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}`, { method: 'DELETE' });
  }
}
