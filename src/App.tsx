import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { DataProvider } from './state/data';
import { useSettings } from './state/settings';
import { useUI, type Screen } from './state/ui';
import { overlayCount, useBackHandler } from './state/backStack';
import { toast } from './state/toast';
import { ensureSeeded } from './db/repo';
import { loadDevSeedIfNeeded } from './import/applyImport';
import { BottomNav } from './components/layout/BottomNav';
import { EntrySheet } from './components/entry/EntrySheet';
import { Toaster } from './components/ui/Overlays';
import { spring } from './lib/motion';
import { HomeScreen } from './screens/Home';
import { BookScreen } from './screens/Book';
import { MoreScreen } from './screens/More';
import { useBackupScheduler } from './backup/scheduler';
import { applySystemBars, hideSplash, isNative } from './native/platform';

// Screens opened less often load on demand, keeping app start fast.
const named = <K extends string>(load: () => Promise<Record<K, React.ComponentType<never>>>, key: K) =>
  lazy(() => load().then((m) => ({ default: m[key] as React.ComponentType<Record<string, unknown>> })));
const ReportsScreen = named(() => import('./screens/Reports'), 'ReportsScreen');
const AccountsScreen = named(() => import('./screens/Accounts'), 'AccountsScreen');
const CategoriesScreen = named(() => import('./screens/Categories'), 'CategoriesScreen');
const BalanceCheckScreen = named(() => import('./screens/BalanceCheck'), 'BalanceCheckScreen');
const BackupScreen = named(() => import('./screens/Backup'), 'BackupScreen');
const DriveScreen = named(() => import('./screens/Drive'), 'DriveScreen');
const ImportScreen = named(() => import('./screens/Import'), 'ImportScreen');
const SettingsScreen = named(() => import('./screens/Settings'), 'SettingsScreen');
const TrashScreen = named(() => import('./screens/Trash'), 'TrashScreen');
const SearchScreen = named(() => import('./screens/Search'), 'SearchScreen');
const AboutScreen = named(() => import('./screens/About'), 'AboutScreen');

export function App() {
  const [booted, setBooted] = useState(false);
  const loadSettings = useSettings((s) => s.load);

  useEffect(() => {
    (async () => {
      await ensureSeeded();
      const seeded = await loadDevSeedIfNeeded().catch((e) => {
        console.error('Dev seed failed', e);
        return null;
      });
      await loadSettings();
      setBooted(true);
      void hideSplash();
      if (seeded) toast({ message: `Loaded your Money Manager data · ${seeded.imported} entries`, tone: 'success' }, 5000);
    })();
  }, [loadSettings]);

  useThemeSync();

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative mx-auto min-h-dvh max-w-[480px] bg-bg shadow-[0_0_80px_-20px_rgba(0,0,0,0.6)]">
        {booted ? (
          <DataProvider fallback={<Splash />}>
            <Shell />
          </DataProvider>
        ) : (
          <Splash />
        )}
      </div>
    </MotionConfig>
  );
}

function Shell() {
  const tab = useUI((s) => s.tab);
  const stack = useUI((s) => s.stack);
  useBackupScheduler();
  useAndroidBackButton();
  return (
    <>
      <main>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.2 } }} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
            <Suspense fallback={<ScreenFallback />}>
              {tab === 'home' && <HomeScreen />}
              {tab === 'book' && <BookScreen />}
              {tab === 'reports' && <ReportsScreen />}
              {tab === 'more' && <MoreScreen />}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>
      <BottomNav />
      <AnimatePresence>
        {stack.map((s, i) => (
          <StackLayer key={`${s.name}-${i}`} screen={s} depth={i} />
        ))}
      </AnimatePresence>
      <EntrySheet />
      <Toaster />
    </>
  );
}

function StackLayer({ screen, depth }: { screen: Screen; depth: number }) {
  const popScreen = useUI((s) => s.popScreen);
  useBackHandler(true, popScreen);
  let content: ReactNode = null;
  switch (screen.name) {
    case 'accounts':
      content = <AccountsScreen />;
      break;
    case 'categories':
      content = <CategoriesScreen />;
      break;
    case 'balance-check':
      content = <BalanceCheckScreen initialAccountId={screen.accountId} />;
      break;
    case 'backup':
      content = <BackupScreen />;
      break;
    case 'drive':
      content = <DriveScreen />;
      break;
    case 'import':
      content = <ImportScreen />;
      break;
    case 'settings':
      content = <SettingsScreen />;
      break;
    case 'trash':
      content = <TrashScreen />;
      break;
    case 'search':
      content = <SearchScreen />;
      break;
    case 'about':
      content = <AboutScreen />;
      break;
  }
  return (
    <motion.div
      className="fixed inset-y-0 left-0 right-0 z-[45] mx-auto max-w-[480px] overflow-y-auto bg-bg"
      style={{ zIndex: 45 + depth }}
      initial={{ x: '100%' }}
      animate={{ x: 0, transition: spring.screen }}
      exit={{ x: '100%', transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
    >
      <Suspense fallback={<ScreenFallback />}>{content}</Suspense>
    </motion.div>
  );
}

function ScreenFallback() {
  return <div className="min-h-dvh" aria-busy="true" />;
}

/**
 * Android back button: closes the top sheet/dialog/screen first, then returns to Home,
 * and on Home sends the app to the background (standard Android behaviour).
 */
function useAndroidBackButton() {
  useEffect(() => {
    if (!isNative) return;
    let remove: (() => void) | undefined;
    void (async () => {
      const { App: CapApp } = await import('@capacitor/app');
      const handle = await CapApp.addListener('backButton', () => {
        if (overlayCount() > 0) {
          window.history.back();
          return;
        }
        const ui = useUI.getState();
        if (ui.tab !== 'home') {
          ui.setTab('home');
          window.scrollTo({ top: 0 });
          return;
        }
        void CapApp.minimizeApp();
      });
      remove = () => void handle.remove();
    })();
    return () => remove?.();
  }, []);
}

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }} className="text-center">
        <p className="gold-text font-serif text-[42px] font-semibold tracking-[-0.01em]">InOutly</p>
        <p className="mt-1 text-[12px] uppercase tracking-[0.3em] text-text-3">Daily Money Tracker</p>
      </motion.div>
    </div>
  );
}

function useThemeSync() {
  const theme = useSettings((s) => s.s.theme);
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme;
      root.dataset.theme = resolved;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#0A0A0C' : '#F6F3EC');
      void applySystemBars(resolved);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}
