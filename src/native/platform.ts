import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';

/** True inside the Android app (Capacitor), false in a normal browser. */
export const isNative = Capacitor.isNativePlatform();

/** Native colour behind the status and gesture bars (see WindowBackgroundPlugin.java). */
const WindowBackground = registerPlugin<{ setColor(options: { color: string }): Promise<void> }>('WindowBackground');

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error ?? new Error('Could not read file'));
    r.readAsDataURL(blob);
  });
}

/**
 * Saves a generated file. Browser: normal download. Android: writes it to the app cache
 * and opens the share sheet (Drive, WhatsApp, Files, email…).
 */
export async function saveFile(blob: Blob, fileName: string, title = fileName): Promise<'downloaded' | 'shared'> {
  if (!isNative) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    return 'downloaded';
  }
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const written = await Filesystem.writeFile({ path: `exports/${fileName}`, data: await blobToBase64(blob), directory: Directory.Cache, recursive: true });
  try {
    await Share.share({ title, files: [written.uri] });
  } catch (e) {
    // Closing the share sheet without picking an app is not an error.
    if (!/cancel/i.test(String((e as Error)?.message ?? e))) throw e;
  }
  return 'shared';
}

export function savedMessage(what: string, how: 'downloaded' | 'shared'): string {
  return how === 'shared' ? `${what} ready to share` : `${what} saved to Downloads`;
}

export async function applySystemBars(theme: 'dark' | 'light'): Promise<void> {
  if (!isNative) return;
  try {
    await SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
  } catch {
    /* older WebView — ignore */
  }
  try {
    // After setStyle, which resets the window colour to the fixed near-black theme background.
    await WindowBackground.setColor({ color: theme === 'dark' ? '#0A0A0C' : '#F6F3EC' });
  } catch {
    /* not critical — the bars keep the default colour */
  }
}

export async function hideSplash(): Promise<void> {
  if (!isNative) return;
  const { SplashScreen } = await import('@capacitor/splash-screen');
  await SplashScreen.hide({ fadeOutDuration: 250 });
}
