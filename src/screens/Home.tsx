import { motion, useSpring } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, CaretRight, DownloadSimple, GearSix, MagnifyingGlass, Plus, TrendDown, TrendUp, Wallet, type Icon } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { TrendChart } from '../components/charts/TrendChart';
import { Coin, type CoinRef } from '../components/coin/Coin';
import { Engraving } from '../components/ui/Engraving';
import { RollingMoney } from '../components/ui/Rolling';
import { IconButton } from '../components/ui/Button';
import { FitFigure, TintIcon } from '../components/ui/Money';
import { SectionTitle } from '../components/ui/Controls';
import { EntryRow } from '../components/ledger/EntryRow';
import { useData } from '../state/data';
import { useFmt } from '../state/settings';
import { useUI } from '../state/ui';
import { useIntro } from '../state/intro';
import { onCoinMoment } from '../state/coin';
import { balanceAt, dayKey, summarize } from '../lib/ledger';
import { pctChange } from '../lib/money';
import { onTilt } from '../lib/tilt';
import { addDays, endOfDay, endOfMonth, format, startOfDay, startOfMonth, addMonths } from '../lib/dates';
import { DriveStatusRow } from '../components/backup/DriveStatus';
import { useDriveStatus } from '../backup/driveSession';

/** Coin box in the hero (the coin itself is 88% of it). Smaller on narrow phones, so the figures beside it keep their room. */
const coinBox = () => Math.max(124, Math.min(156, Math.round(window.innerWidth * 0.4)));

/** The opening plays once per app start; coming back to Home later shows it as it is. */
let opened = false;

/**
 * Keeps showing the old value while `held`, then updates a moment later. Used so the balance
 * rolls after the entry sheet has closed, where it can be seen.
 */
function useHeld<T>(value: T, held: boolean): T {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (held || Object.is(shown, value)) return;
    const t = window.setTimeout(() => setShown(value), 200);
    return () => window.clearTimeout(t);
  }, [value, held, shown]);
  return shown;
}

export function HomeScreen() {
  const { ledger, activeAccounts } = useData();
  const fmt = useFmt();
  const push = useUI((s) => s.push);
  const setTab = useUI((s) => s.setTab);
  const setScope = useUI((s) => s.setScope);
  const showDay = useUI((s) => s.showDay);
  const entryOpen = useUI((s) => s.entry !== null);
  const covered = useUI((s) => s.entry !== null || s.stack.length > 0);
  const drive = useDriveStatus();
  const revealed = useIntro((s) => s.revealed);
  const landed = useIntro((s) => s.landed);
  const [first] = useState(!opened);
  const [coinSize] = useState(coinBox);
  useEffect(() => {
    if (landed) opened = true;
  }, [landed]);

  const stats = useMemo(() => {
    const now = Date.now();
    const today = summarize(ledger, startOfDay(now).getTime(), endOfDay(now).getTime(), null);
    const mStart = startOfMonth(now).getTime();
    const month = summarize(ledger, mStart, endOfMonth(now).getTime(), null);
    // Compare month-to-date with the same stretch of last month (fair comparison).
    const lmStart = addMonths(mStart, -1).getTime();
    const lastSame = summarize(ledger, lmStart, lmStart + (now - mStart), null);
    const days = Array.from({ length: 30 }, (_, i) => endOfDay(addDays(startOfDay(now), i - 29)).getTime());
    const trend = days.map((d) => balanceAt(ledger, d, null));
    const recent = ledger.rows.slice(-6).reverse();
    return { today, month, lastSame, days, trend, recent };
  }, [ledger]);

  const total = useHeld(ledger.totalNow, entryOpen);
  const trend = useHeld(stats.trend, entryOpen);
  const outChange = pctChange(stats.month.out, stats.lastSame.out);
  const empty = ledger.rows.length === 0;

  // Sliding along the line shows the balance of that day.
  const [day, setDay] = useState<number | null>(null);
  const reading = day !== null ? { date: stats.days[day], value: trend[day] } : null;

  const coin = useRef<CoinRef>(null);
  useEffect(() => onCoinMoment((m) => coin.current?.play(m)), []);

  // Light on the engraving follows the phone.
  const light = useSpring(-0.12, { stiffness: 90, damping: 20 });
  useEffect(() => (covered ? undefined : onTilt((x) => light.set(-0.12 + x * 0.75))), [covered, light]);

  const rise = (i: number) => (first ? { className: revealed ? 'rise' : 'rise rise-wait', style: { '--i': i } as CSSProperties } : {});

  return (
    <div className="relative pb-36">
      {/* Engraved medallion behind the coin, fading into the page */}
      <div
        className="hero-ground pointer-events-none absolute inset-x-0 top-0 h-[440px] overflow-hidden"
        style={{ '--cx': `calc(100% - ${coinSize / 2 + 6}px)`, '--cy': `calc(env(safe-area-inset-top) + ${60 + coinSize / 2}px)` } as CSSProperties}
        aria-hidden
      >
        <Engraving pattern="medallion" light={light} className="size-[560px]" style={{ left: 'calc(var(--cx) - 280px)', top: 'calc(var(--cy) - 280px)' }} />
        {/* On older Android WebViews the page starts below the status bar: fade out instead of a hard edge */}
        <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-bg to-transparent" />
      </div>

      <TopBar
        title={<span className="gold-text">InOutly</span>}
        eyebrow={format(Date.now(), 'EEEE, d MMMM')}
        actions={
          <>
            <IconButton label="Search entries" onClick={() => push({ name: 'search' })}>
              <MagnifyingGlass size={22} weight="bold" />
            </IconButton>
            <IconButton label="Settings" onClick={() => push({ name: 'settings' })}>
              <GearSix size={22} weight="bold" />
            </IconButton>
          </>
        }
      />

      <div className="px-5">
        <section className="@container relative" aria-label="Balance">
          <div className="flex items-end" style={{ minHeight: coinSize - 14 }}>
            <div {...rise(0)} className={`min-w-0 flex-1 pb-3 ${rise(0).className ?? ''}`}>
              <p className="text-[15px] font-medium text-text-2">{reading ? `Balance on ${format(reading.date, 'd MMM')}` : 'Total balance'}</p>
              <p className="mt-1 text-[13.5px] text-text-3">
                {activeAccounts.length} account{activeAccounts.length === 1 ? '' : 's'}
              </p>
              {!empty && stats.month.net !== 0 && (
                <p className={`relative z-10 mt-2.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold ${stats.month.net > 0 ? 'bg-in-soft text-in' : 'bg-out-soft text-out'}`}>
                  {stats.month.net > 0 ? <TrendUp size={14} weight="bold" aria-hidden /> : <TrendDown size={14} weight="bold" aria-hidden />}
                  <span className="tnum">
                    {stats.month.net > 0 ? '+' : '−'}
                    {fmt.num(stats.month.net)}
                  </span>
                  <span className="font-medium text-text-2">in {format(Date.now(), 'MMM')}</span>
                </p>
              )}
            </div>
            <div data-coin-slot className="-mr-3.5 -mt-1 self-start" style={{ width: coinSize, height: coinSize, visibility: landed ? 'visible' : 'hidden' }}>
              <Coin ref={coin} size={coinSize} ready={landed} covered={covered} interactive />
            </div>
          </div>

          <div {...rise(1)}>
            <RollingMoney value={reading ? reading.value : total} ready={revealed} still={!first} fast={reading !== null} maxSize={50} className="font-semibold leading-none tracking-[-0.03em] text-text" />
          </div>
        </section>

        {!empty && (
          <div {...rise(2)}>
            <TrendChart
              values={trend}
              height={104}
              ready={revealed}
              still={!first}
              onScrub={setDay}
              resetAfter={700}
              label={`Balance over the last 30 days, from ${fmt.money(trend[0])} to ${fmt.money(trend[trend.length - 1])}`}
              className="-mx-5 mt-2"
            />
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <TodayTile icon={ArrowDownLeft} label="In today" value={stats.today.in} tone="in" onClick={() => showDay(dayKey(Date.now()), null)} />
              <TodayTile icon={ArrowUpRight} label="Out today" value={stats.today.out} tone="out" onClick={() => showDay(dayKey(Date.now()), null)} />
            </div>
          </div>
        )}

        {empty && (
          <div {...rise(2)}>
            <FirstSteps />
          </div>
        )}

        {/* This month */}
        {!empty && (
          <div {...rise(3)}>
            <section className="card mt-4 p-4" aria-label="This month">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-[18px] font-semibold text-text">{format(Date.now(), 'MMMM')} so far</h2>
                <TextLink onClick={() => setTab('reports')}>Reports</TextLink>
              </div>
              <div className="mt-2.5 space-y-3">
                <FlowLine label="In" value={stats.month.in} max={Math.max(stats.month.in, stats.month.out)} tone="in" ready={revealed} />
                <FlowLine label="Out" value={stats.month.out} max={Math.max(stats.month.in, stats.month.out)} tone="out" ready={revealed} />
              </div>
              <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-border pt-3">
                <span className="text-[14px] text-text-2">{stats.month.net >= 0 ? 'Left over' : 'Overspent'}</span>
                <span className="tnum text-[17px] font-semibold text-text">{fmt.money(Math.abs(stats.month.net), 'never')}</span>
              </div>
              {outChange !== null && stats.lastSame.out > 0 && Math.abs(outChange) >= 0.5 && (
                <p className="mt-1 text-[13.5px] leading-snug text-text-3">
                  Spending is{' '}
                  <span className={`font-semibold ${outChange > 0 ? 'text-out' : 'text-in'}`}>
                    {Math.abs(outChange).toFixed(0)}% {outChange > 0 ? 'higher' : 'lower'}
                  </span>{' '}
                  than the same days last month.
                </p>
              )}
            </section>
          </div>
        )}

        {/* Accounts */}
        <div {...rise(4)}>
          <SectionTitle action={<TextLink onClick={() => push({ name: 'accounts' })}>Manage</TextLink>}>Accounts</SectionTitle>
          <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-5">
            {activeAccounts.map((a) => (
              <motion.button
                key={a.id}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  setScope(a.id);
                  setTab('book');
                }}
                className="account-card relative flex h-[122px] min-w-[188px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[22px] p-4 text-left"
                style={{ '--tone': a.color } as CSSProperties}
              >
                <Engraving pattern="rosette" light={light} className="-right-[74px] -top-[74px] size-[208px]" style={{ background: 'color-mix(in srgb, var(--tone) 42%, transparent)' }} />
                <span className="relative flex items-center gap-2.5">
                  <TintIcon icon={a.icon} color={a.color} size={34} />
                  <span className="truncate text-[15px] font-medium text-text-2">{a.name}</span>
                </span>
                <span className="tnum relative whitespace-nowrap text-[19px] font-semibold tracking-[-0.01em] text-text">{fmt.money(ledger.byAccountNow.get(a.id) ?? 0)}</span>
              </motion.button>
            ))}
          </div>
        </div>

        {/* Recent */}
        {!empty && (
          <div {...rise(5)}>
            <SectionTitle className="mt-2" action={<TextLink onClick={() => setTab('book')}>See all</TextLink>}>
              Recent entries
            </SectionTitle>
            <div className="card divide-y divide-[var(--border)] overflow-hidden">
              {stats.recent.map((r) => (
                <EntryRow key={r.entry.id} row={r} scope={null} showDate={format(r.entry.date, 'd MMM')} />
              ))}
            </div>
          </div>
        )}

        {/* Google Drive backup status (refreshes every minute) */}
        <div {...rise(6)}>
          <DriveStatusRow st={drive} onClick={() => push({ name: 'drive' })} className="mt-4" />
        </div>
      </div>
    </div>
  );
}

function TextLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="-my-2 -mr-2 flex h-11 items-center gap-0.5 rounded-xl px-2 text-[14px] font-semibold text-gold">
      {children} <CaretRight size={13} weight="bold" aria-hidden />
    </button>
  );
}

function TodayTile({ icon: I, label, value, tone, onClick }: { icon: Icon; label: string; value: number; tone: 'in' | 'out'; onClick: () => void }) {
  const fmt = useFmt();
  return (
    <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={onClick} className="card flex items-center gap-2.5 rounded-[20px] px-3 py-3 text-left">
      <span className={`grid size-9 shrink-0 place-items-center rounded-full ${tone === 'in' ? 'bg-in-soft text-in' : 'bg-out-soft text-out'}`} aria-hidden>
        <I size={17} weight="bold" />
      </span>
      <span className="@container min-w-0 flex-1">
        <span className="block text-[13px] text-text-3">{label}</span>
        <FitFigure text={fmt.num(value)} max={16} className="font-semibold text-text" />
      </span>
    </motion.button>
  );
}

/** One labelled amount with a bar, so In and Out can be compared at a glance. */
function FlowLine({ label, value, max, tone, ready }: { label: string; value: number; max: number; tone: 'in' | 'out'; ready: boolean }) {
  const fmt = useFmt();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[14px] text-text-2">{label}</span>
        <span className={`tnum text-[15.5px] font-semibold ${tone === 'in' ? 'text-in' : 'text-out'}`}>
          {value === 0 ? '' : tone === 'in' ? '+' : '−'}
          {fmt.money(value, 'never')}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-3">
        <motion.div
          className={`h-full w-full origin-left rounded-full ${tone === 'in' ? 'bg-in' : 'bg-out'} ${ready ? '' : 'will-change-transform'}`}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: ready && max > 0 ? value / max : 0 }}
          transition={{ duration: 0.9, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
    </div>
  );
}

/** What a new user sees instead of empty charts: three ways to begin. */
function FirstSteps() {
  const push = useUI((s) => s.push);
  const openEntry = useUI((s) => s.openEntry);
  const steps: { icon: Icon; title: string; body: string; run: () => void }[] = [
    { icon: Wallet, title: 'Enter your opening balances', body: 'What is in your cash, bank and wallet right now', run: () => push({ name: 'accounts' }) },
    { icon: Plus, title: 'Add your first entry', body: 'Money in or money out, in a few taps', run: () => openEntry() },
    { icon: DownloadSimple, title: 'Bring your old records', body: 'Import from Money Manager or Excel', run: () => push({ name: 'import' }) },
  ];
  return (
    <section className="card mt-6 overflow-hidden" aria-label="Getting started">
      <h2 className="px-4 pb-1 pt-4 font-serif text-[19px] font-semibold text-text">Start your cash book</h2>
      <div className="divide-y divide-[var(--border)]">
        {steps.map((s) => (
          <motion.button key={s.title} type="button" whileTap={{ scale: 0.985 }} onClick={s.run} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gold-soft text-gold" aria-hidden>
              <s.icon size={21} weight="bold" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15.5px] font-semibold text-text">{s.title}</span>
              <span className="mt-0.5 block text-[13.5px] leading-snug text-text-3">{s.body}</span>
            </span>
            <CaretRight size={16} className="shrink-0 text-text-3" aria-hidden />
          </motion.button>
        ))}
      </div>
    </section>
  );
}
