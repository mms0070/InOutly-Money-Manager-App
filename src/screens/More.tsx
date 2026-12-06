import { motion } from 'motion/react';
import { ArrowRight, CaretRight, DownloadSimple, Files, Info, Palette, Scales, Tag, Trash, Wallet } from '@phosphor-icons/react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { AnimatedMoney, TintIcon } from '../components/ui/Money';
import { DriveChip, DriveGlyph } from '../components/backup/DriveStatus';
import { CurrencyCard, CurrencyPicker, SoundTile, ThemePicker, VibrationTile } from '../components/settings/SettingsBlocks';
import { TONE_COLOR, useDriveStatus } from '../backup/driveSession';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { press } from '../lib/motion';

const soft = (c: string, pct = 14) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;

/** Accent colours for the shortcuts: mid-tones that read on both the dark and light theme. */
const ACCENT = {
  accounts: 'var(--gold)',
  categories: '#8b6cf0',
  check: 'var(--in)',
  files: 'var(--transfer)',
  import: '#d9762b',
  trash: 'var(--out)',
  about: 'var(--gold-strong)',
} as const;

const enter = (i: number) => ({ initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0, transition: { delay: i * 0.04 } } });

function Tile({ children, onClick, className = '', style, i = 0 }: { children: ReactNode; onClick: () => void; className?: string; style?: CSSProperties; i?: number }) {
  return (
    <motion.button type="button" {...enter(i)} whileTap={press} onClick={onClick} style={style} className={`rounded-[22px] bg-surface p-3.5 text-left hairline hover:bg-surface-2 ${className}`}>
      {children}
    </motion.button>
  );
}

function IconBlob({ color, children, size = 40 }: { color: string; children: ReactNode; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-2xl" style={{ width: size, height: size, color, background: soft(color) }}>
      {children}
    </span>
  );
}

/** More tab as a bento board: backup status, money and quick settings as tiles of different sizes. */
export function MoreScreen() {
  const push = useUI((s) => s.push);
  const { activeAccounts, categories, trash, ledger } = useData();
  const st = useDriveStatus();
  const [picking, setPicking] = useState(false);
  const tone = TONE_COLOR[st.tone];
  const categoryCount = categories.filter((c) => !c.archived).length;

  return (
    <div className="pb-32">
      <TopBar title="More" eyebrow="Your space" />
      <div className="grid grid-cols-2 gap-3 px-5">
        {/* Google Drive */}
        <Tile
          i={0}
          onClick={() => push({ name: 'drive' })}
          className="col-span-2 !p-4"
          style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${tone} 13%, var(--surface)), var(--surface) 70%)`, boxShadow: `inset 0 0 0 1px ${soft(tone, 30)}` }}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-text-3">Google Drive backup</span>
            <DriveChip st={st} />
          </span>
          <span className="mt-3 flex items-center gap-3.5">
            <DriveGlyph st={st} size={50} />
            <span className="min-w-0 flex-1">
              <span className="block text-[16.5px] font-semibold leading-snug text-text">{st.headline}</span>
              <span className="block truncate text-[12.5px] text-text-3">{st.detail}</span>
            </span>
            <CaretRight size={16} className="shrink-0 text-text-3" aria-hidden />
          </span>
        </Tile>

        {/* Accounts (tall) */}
        <Tile
          i={1}
          onClick={() => push({ name: 'accounts' })}
          className="row-span-2 flex flex-col justify-between"
          style={{ background: 'linear-gradient(160deg, var(--hero-from), var(--hero-to))', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--gold) 26%, transparent)' }}
        >
          <span className="flex items-center gap-2">
            <IconBlob color={ACCENT.accounts} size={34}>
              <Wallet size={19} weight="duotone" />
            </IconBlob>
            <span className="text-[14px] font-semibold text-text">Accounts</span>
          </span>
          <span className="mt-4 block">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-text-3">Total</span>
            <AnimatedMoney value={ledger.totalNow} className="tnum block whitespace-nowrap text-[19px] font-semibold tracking-[-0.01em] text-text" />
          </span>
          <span className="mt-4 flex items-center justify-between">
            <span className="flex -space-x-2">
              {activeAccounts.slice(0, 4).map((a) => (
                <span key={a.id} className="rounded-full ring-2 ring-[var(--hero-to)]">
                  <TintIcon icon={a.icon} color={a.color} size={26} />
                </span>
              ))}
            </span>
            <span className="text-[12px] font-medium text-text-3">{activeAccounts.length} total</span>
          </span>
        </Tile>

        <Tile i={2} onClick={() => push({ name: 'categories' })}>
          <IconBlob color={ACCENT.categories}>
            <Tag size={21} weight="duotone" />
          </IconBlob>
          <span className="mt-3 block text-[14.5px] font-semibold text-text">Categories</span>
          <span className="block text-[12px] text-text-3">{categoryCount} active</span>
        </Tile>
        <Tile i={3} onClick={() => push({ name: 'balance-check' })}>
          <IconBlob color={ACCENT.check}>
            <Scales size={21} weight="duotone" />
          </IconBlob>
          <span className="mt-3 block text-[14.5px] font-semibold text-text">Balance check</span>
          <span className="block text-[12px] text-text-3">Match a statement</span>
        </Tile>

        {/* Theme */}
        <motion.div {...enter(4)} className="col-span-2 rounded-[22px] bg-surface p-3.5 hairline">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-2 text-[14.5px] font-semibold text-text">
              <Palette size={19} weight="duotone" className="text-gold" aria-hidden /> Theme
            </span>
            <button type="button" onClick={() => push({ name: 'settings' })} className="flex h-8 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-semibold text-gold hover:bg-gold-soft">
              All settings <ArrowRight size={13} weight="bold" aria-hidden />
            </button>
          </div>
          <ThemePicker height={54} />
        </motion.div>

        <SoundTile />
        <VibrationTile />

        <motion.div {...enter(6)} className="col-span-2">
          <CurrencyCard compact onOpen={() => setPicking(true)} />
        </motion.div>

        {/* Small tiles */}
        <div className="col-span-2 grid grid-cols-4 gap-2.5">
          {[
            { icon: <Files size={22} weight="duotone" />, label: 'Files', color: ACCENT.files, go: () => push({ name: 'backup' }) },
            { icon: <DownloadSimple size={22} weight="duotone" />, label: 'Import', color: ACCENT.import, go: () => push({ name: 'import' }) },
            { icon: <Trash size={22} weight="duotone" />, label: 'Trash', color: ACCENT.trash, go: () => push({ name: 'trash' }), badge: trash.length },
            { icon: <Info size={22} weight="duotone" />, label: 'About', color: ACCENT.about, go: () => push({ name: 'about' }) },
          ].map((t, i) => (
            <motion.button
              key={t.label}
              type="button"
              {...enter(7 + i)}
              whileTap={press}
              onClick={t.go}
              aria-label={t.badge ? `${t.label}, ${t.badge} deleted` : t.label}
              className="relative flex aspect-square flex-col items-center justify-center gap-1.5 rounded-[20px] bg-surface hairline hover:bg-surface-2"
            >
              <span style={{ color: t.color }} aria-hidden>
                {t.icon}
              </span>
              <span className="text-[12px] font-semibold text-text-2" aria-hidden>
                {t.label}
              </span>
              {!!t.badge && (
                <span className="tnum absolute right-2 top-2 grid h-5 min-w-5 place-items-center rounded-full bg-out px-1 text-[10.5px] font-bold text-[var(--bg)]" aria-hidden>
                  {t.badge}
                </span>
              )}
            </motion.button>
          ))}
        </div>
      </div>
      <p className="mt-9 text-center font-serif text-[15px] text-text-3">
        <span className="gold-text font-semibold">InOutly</span> · Daily Money Tracker
      </p>
      <CurrencyPicker open={picking} onClose={() => setPicking(false)} />
    </div>
  );
}
