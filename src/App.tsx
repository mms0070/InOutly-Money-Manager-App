import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { DataProvider } from './state/data';
import { useSettings } from './state/settings';
import { useUI, type Screen, type Tab } from './state/ui';
import { useTheme } from './state/theme';
import { overlayCount, useBackHandler } from './state/backStack';
import { toast } from './state/toast';
import { ensureSeeded } from './db/repo';
import { loadDevSeedIfNeeded } from './import/applyImport';
import { BottomNav } from './components/layout/BottomNav';
import { EntrySheet } from './components/entry/EntrySheet';
import { Toaster } from './components/ui/Overlays';
import { Splash } from './components/Splash';
import { spring } from './lib/motion';
import { HomeScreen } from './screens/Home';
import { BookScreen } from './screens/Book';
import { MoreScreen } from './screens/More';
import { useBackupScheduler } from './backup/scheduler';
import { applySystemBars, isNative } from './native/platform';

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
  const [opening, setOpening] = useState(false);
  const [ready, setReady] = useState(false);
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
      if (seeded) toast({ message: `Loaded your Money Manager data · ${seeded.imported} entries`, tone: 'success' }, 5000);
    })();
  }, [loadSettings]);

  useThemeSync();

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative mx-auto min-h-dvh max-w-[480px] overflow-x-clip bg-bg shadow-[0_0_80px_-20px_rgba(0,0,0,0.6)]">
        {booted && opening && (
          <DataProvider fallback={null}>
            <Shell onReady={() => setReady(true)} />
          </DataProvider>
        )}
      </div>
      <Splash ready={ready} onPlaying={() => setOpening(true)} />
    </MotionConfig>
  );
}

const TAB_ORDER: Tab[] = ['home', 'book', 'reports', 'more'];

/** Tabs move the way they sit in the bar: to the right for a later tab, to the left for an earlier one. */
const tabMotion = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 28 }),
  shown: { opacity: 1, x: 0, transition: { x: spring.soft, opacity: { duration: 0.18 } } },
  leave: (dir: number) => ({ opacity: 0, x: dir * -14, transition: { duration: 0.09 } }),
};

/** How far the screen underneath slides when another one covers it. */
const COVERED = { x: '-18%', transition: spring.screen };
const UNCOVERED = { x: 0, transition: spring.screen };

function Shell({ onReady }: { onReady: () => void }) {
  const tab = useUI((s) => s.tab);
  const stack = useUI((s) => s.stack);
  const from = useRef(tab);
  const dir = useRef(0);
  if (from.current !== tab) {
    dir.current = Math.sign(TAB_ORDER.indexOf(tab) - TAB_ORDER.indexOf(from.current));
    from.current = tab;
  }
  const ready = useRef(onReady);
  ready.current = onReady;
  useEffect(() => ready.current(), []);
  useBackupScheduler();
  useAndroidBackButton();
  return (
    <>
      <motion.main initial={false} animate={stack.length > 0 ? COVERED : UNCOVERED}>
        <AnimatePresence mode="wait" initial={false} custom={dir.current}>
          <motion.div key={tab} custom={dir.current} variants={tabMotion} initial="enter" animate="shown" exit="leave">
            <Suspense fallback={<ScreenFallback />}>
              {tab === 'home' && <HomeScreen />}
              {tab === 'book' && <BookScreen />}
              {tab === 'reports' && <ReportsScreen />}
              {tab === 'more' && <MoreScreen />}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </motion.main>
      <BottomNav />
      <AnimatePresence>
        {stack.map((s, i) => (
          <StackLayer key={`${s.name}-${i}`} screen={s} depth={i} covered={i < stack.length - 1} />
        ))}
      </AnimatePresence>
      <EntrySheet />
      <Toaster />
    </>
  );
}

function StackLayer({ screen, depth, covered }: { screen: Screen; depth: number; covered: boolean }) {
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
      className="fixed inset-y-0 left-0 right-0 z-[45] mx-auto max-w-[480px] overflow-y-auto bg-bg shadow-[-24px_0_48px_-20px_rgba(0,0,0,0.55)]"
      style={{ zIndex: 45 + depth }}
      initial={{ x: '100%' }}
      animate={covered ? COVERED : UNCOVERED}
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

function useThemeSync() {
  const theme = useSettings((s) => s.s.theme);
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme;
      root.dataset.theme = resolved;
      useTheme.setState({ resolved });
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#0A0A0C' : '#F6F3EC');
      void applySystemBars(resolved);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}
