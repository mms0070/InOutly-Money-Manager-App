import { motion } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, CaretRight, CloudCheck, CloudSlash, GearSix, MagnifyingGlass, Plus, Receipt } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { Sparkline } from '../components/ui/Sparkline';
import { IconButton, Button } from '../components/ui/Button';
import { AnimatedMoney, TintIcon } from '../components/ui/Money';
import { SectionTitle, EmptyState } from '../components/ui/Controls';
import { EntryRow } from '../components/ledger/EntryRow';
import { useData } from '../state/data';
import { useFmt, useSetting } from '../state/settings';
import { useUI } from '../state/ui';
import { balanceAt, summarize } from '../lib/ledger';
import { pctChange } from '../lib/money';
import { addDays, endOfDay, endOfMonth, format, startOfDay, startOfMonth, addMonths } from '../lib/dates';
import { formatDistanceToNowStrict } from 'date-fns';

export function HomeScreen() {
  const { ledger, activeAccounts } = useData();
  const fmt = useFmt();
  const push = useUI((s) => s.push);
  const setTab = useUI((s) => s.setTab);
  const setScope = useUI((s) => s.setScope);
  const openEntry = useUI((s) => s.openEntry);
  const lastBackupAt = useSetting('lastBackupAt');
  const schedule = useSetting('backupSchedule');

  const stats = useMemo(() => {
    const now = Date.now();
    const today = summarize(ledger, startOfDay(now).getTime(), endOfDay(now).getTime(), null);
    const mStart = startOfMonth(now).getTime();
    const month = summarize(ledger, mStart, endOfMonth(now).getTime(), null);
    // Compare month-to-date with the same stretch of last month (fair comparison).
    const lmStart = addMonths(mStart, -1).getTime();
    const lastSame = summarize(ledger, lmStart, lmStart + (now - mStart), null);
    const trend = Array.from({ length: 30 }, (_, i) => balanceAt(ledger, endOfDay(addDays(startOfDay(now), i - 29)).getTime(), null));
    const recent = ledger.rows.slice(-6).reverse();
    return { today, month, lastSame, trend, recent };
  }, [ledger]);

  const outChange = pctChange(stats.month.out, stats.lastSame.out);

  return (
    <div className="pb-32">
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
        {/* Hero balance */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden rounded-[28px] p-5 pb-0 shadow-[var(--shadow)]"
          style={{ background: 'linear-gradient(150deg, var(--hero-from), var(--hero-to))', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--gold) 28%, transparent), var(--shadow)' }}
        >
          <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--gold)_22%,transparent),transparent_70%)]" aria-hidden />
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-text-3">Total balance</p>
          <AnimatedMoney value={ledger.totalNow} className="mt-1.5 block text-[36px] font-semibold leading-tight tracking-[-0.02em] text-text" />
          <p className="mt-1 text-[13px] text-text-3">
            Across {activeAccounts.length} account{activeAccounts.length === 1 ? '' : 's'}
          </p>
          <div className="mt-4 flex gap-2">
            <Pill icon={<ArrowDownLeft size={14} weight="bold" />} label="Today in" value={fmt.num(stats.today.in)} tone="in" />
            <Pill icon={<ArrowUpRight size={14} weight="bold" />} label="Today out" value={fmt.num(stats.today.out)} tone="out" />
          </div>
          <div className="-mx-5 mt-3">
            <Sparkline values={stats.trend} height={84} />
          </div>
        </motion.section>

        {/* This month */}
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06, duration: 0.35 }} className="mt-4 rounded-[var(--radius-card)] bg-surface p-4 hairline">
          <div className="flex items-center justify-between">
            <p className="font-serif text-[17px] font-semibold text-text">{format(Date.now(), 'MMMM')} so far</p>
            <button type="button" onClick={() => setTab('reports')} className="flex h-9 items-center gap-0.5 rounded-xl px-2 text-[13px] font-semibold text-gold hover:bg-gold-soft">
              Reports <CaretRight size={14} weight="bold" aria-hidden />
            </button>
          </div>
          <div className="mt-3 divide-y divide-[var(--border)] rounded-2xl bg-surface-2">
            <Stat label="Money in" value={`+${fmt.money(stats.month.in, 'never')}`} className="text-in" />
            <Stat label="Money out" value={`−${fmt.money(stats.month.out, 'never')}`} className="text-out" />
            <Stat label="Net" value={fmt.money(stats.month.net, 'always')} className="text-text" />
          </div>
          {outChange !== null && stats.lastSame.out > 0 && (
            <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-[13px] text-text-2">
              Spending is{' '}
              <span className={`font-semibold ${outChange > 0 ? 'text-out' : 'text-in'}`}>
                {outChange > 0 ? '▲' : '▼'} {Math.abs(outChange).toFixed(0)}% {outChange > 0 ? 'higher' : 'lower'}
              </span>{' '}
              than the same days last month.
            </p>
          )}
        </motion.section>

        {/* Accounts */}
        <SectionTitle
          action={
            <button type="button" onClick={() => push({ name: 'accounts' })} className="text-[13px] font-semibold text-gold">
              Manage
            </button>
          }
        >
          Accounts
        </SectionTitle>
        <div className="no-scrollbar -mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1">
          {activeAccounts.map((a, i) => (
            <motion.button
              key={a.id}
              type="button"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0, transition: { delay: 0.05 * i } }}
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                setScope(a.id);
                setTab('book');
              }}
              className="min-w-[150px] max-w-[220px] shrink-0 rounded-[20px] bg-surface p-3.5 text-left hairline hover:bg-surface-2"
            >
              <TintIcon icon={a.icon} color={a.color} size={34} />
              <p className="mt-2.5 truncate text-[13px] font-medium text-text-2">{a.name}</p>
              <p className="tnum whitespace-nowrap text-[15.5px] font-semibold text-text">{fmt.money(ledger.byAccountNow.get(a.id) ?? 0)}</p>
            </motion.button>
          ))}
        </div>

        {/* Recent */}
        <SectionTitle
          action={
            <button type="button" onClick={() => setTab('book')} className="text-[13px] font-semibold text-gold">
              See all
            </button>
          }
        >
          Recent entries
        </SectionTitle>
        <div className="overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
          {stats.recent.length === 0 ? (
            <EmptyState
              icon={<Receipt size={30} weight="duotone" />}
              title="No entries yet"
              body="Tap the gold + button to add your first money in or out."
              action={
                <Button variant="gold" icon={<Plus size={18} weight="bold" />} onClick={() => openEntry()}>
                  Add entry
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {stats.recent.map((r) => (
                <EntryRow key={r.entry.id} row={r} scope={null} showDate={format(r.entry.date, 'd MMM')} />
              ))}
            </div>
          )}
        </div>

        {/* Backup status */}
        <button
          type="button"
          onClick={() => push({ name: 'backup' })}
          className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left hairline hover:bg-surface-2"
        >
          {lastBackupAt ? <CloudCheck size={22} weight="duotone" className="text-in" aria-hidden /> : <CloudSlash size={22} weight="duotone" className="text-warn" aria-hidden />}
          <span className="flex-1 text-[13.5px] text-text-2">
            {lastBackupAt ? `Last backup ${formatDistanceToNowStrict(lastBackupAt, { addSuffix: true })}` : 'Not backed up yet'}
            <span className="text-text-3"> · {schedule === 'off' ? 'Auto backup off' : `Auto backup ${schedule}`}</span>
          </span>
          <CaretRight size={16} className="text-text-3" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function Pill({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: 'in' | 'out' }) {
  return (
    <div className={`flex flex-1 items-center gap-2 rounded-2xl px-3 py-2 ${tone === 'in' ? 'bg-in-soft' : 'bg-out-soft'}`}>
      <span className={`grid size-7 place-items-center rounded-full ${tone === 'in' ? 'bg-in text-[var(--bg)]' : 'bg-out text-[var(--bg)]'}`} aria-hidden>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-medium text-text-3">{label}</span>
        <span className={`tnum block truncate text-[14px] font-semibold ${tone === 'in' ? 'text-in' : 'text-out'}`}>{value}</span>
      </span>
    </div>
  );
}

function Stat({ label, value, className }: { label: string; value: string; className: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
      <p className="text-[13px] font-medium text-text-3">{label}</p>
      <p className={`tnum text-[15.5px] font-semibold ${className}`}>{value}</p>
    </div>
  );
}
