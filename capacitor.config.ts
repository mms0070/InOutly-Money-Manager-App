import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Optional live-reload during development:
 *   set CAP_SERVER_URL=http://10.0.2.2:5173 (emulator → this PC) before `npx cap sync android`.
 * Never set it for release builds — the app must run from the bundled files (offline).
 */
const devServer = process.env.CAP_SERVER_URL;

const config: CapacitorConfig = {
  appId: 'com.musab.inoutly',
  appName: 'InOutly',
  webDir: 'dist',
  backgroundColor: '#0A0A0C',
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: !!devServer,
  },
  ...(devServer ? { server: { url: devServer, cleartext: true } } : {}),
  plugins: {
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    },
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: false,
      backgroundColor: '#0A0A0C',
      showSpinner: false,
    },
  },
};

export default config;
