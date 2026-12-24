import { motion } from 'motion/react';
import { ArrowRight, CaretRight, DownloadSimple, Files, Info, Palette, Scales, Tag, Trash, Wallet } from '@phosphor-icons/react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { TintIcon } from '../components/ui/Money';
import { RollingMoney } from '../components/ui/Rolling';
import { Engraving } from '../components/ui/Engraving';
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
    <motion.button type="button" {...enter(i)} whileTap={press} onClick={onClick} style={style} className={`card p-3.5 text-left ${className}`}>
      {children}
    </motion.button>
  );
}

function IconBlob({ color, children, size = 40 }: { color: string; children: ReactNode; size?: number }) {
  return (
    <span className="tint grid shrink-0 place-items-center" style={{ width: size, height: size, borderRadius: size * 0.34, '--tint': color } as CSSProperties}>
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
    <div className="pb-36">
      <TopBar title="More" />
      <div className="grid grid-cols-2 gap-3 px-5 pt-1">
        {/* Google Drive */}
        <Tile
          i={0}
          onClick={() => push({ name: 'drive' })}
          className="col-span-2 !p-4"
          style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${tone} 14%, var(--surface)), var(--surface) 70%)`, boxShadow: `inset 0 0 0 1px ${soft(tone, 30)}, inset 0 1px 0 var(--edge), var(--card-shadow)` }}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-[14.5px] text-text-2">Google Drive backup</span>
            <DriveChip st={st} />
          </span>
          <span className="mt-3 flex items-center gap-3.5">
            <DriveGlyph st={st} size={50} />
            <span className="min-w-0 flex-1">
              <span className="block text-[16.5px] font-semibold leading-snug text-text">{st.headline}</span>
              <span className="block truncate text-[13px] text-text-3">{st.detail}</span>
            </span>
            <CaretRight size={16} className="shrink-0 text-text-3" aria-hidden />
          </span>
        </Tile>

        {/* Accounts (tall) */}
        <Tile
          i={1}
          onClick={() => push({ name: 'accounts' })}
          className="card-gold relative row-span-2 flex flex-col justify-between overflow-hidden"
        >
          <Engraving pattern="rosette" className="-right-[84px] top-[34px] size-[230px]" />
          <span className="relative flex items-center gap-2.5">
            <IconBlob color={ACCENT.accounts} size={34}>
              <Wallet size={19} weight="duotone" />
            </IconBlob>
            <span className="text-[15px] font-semibold text-text">Accounts</span>
          </span>
          <span className="@container relative mt-4 block">
            <span className="block text-[13.5px] text-text-3">Total</span>
            <RollingMoney value={ledger.totalNow} still maxSize={25} className="mt-0.5 font-semibold tracking-[-0.02em] text-text" />
          </span>
          <span className="relative mt-4 flex items-center justify-between">
            <span className="flex -space-x-2">
              {activeAccounts.slice(0, 4).map((a) => (
                <span key={a.id} className="rounded-[10px] bg-[var(--hero-to)] ring-2 ring-[var(--hero-to)]">
                  <TintIcon icon={a.icon} color={a.color} size={28} />
                </span>
              ))}
            </span>
            <span className="text-[13.5px] text-text-3">{activeAccounts.length} in all</span>
          </span>
        </Tile>

        <Tile i={2} onClick={() => push({ name: 'categories' })}>
          <IconBlob color={ACCENT.categories}>
            <Tag size={21} weight="duotone" />
          </IconBlob>
          <span className="mt-3 block text-[15px] font-semibold text-text">Categories</span>
          <span className="block text-[13px] text-text-3">{categoryCount} active</span>
        </Tile>
        <Tile i={3} onClick={() => push({ name: 'balance-check' })}>
          <IconBlob color={ACCENT.check}>
            <Scales size={21} weight="duotone" />
          </IconBlob>
          <span className="mt-3 block text-[15px] font-semibold text-text">Balance check</span>
          <span className="block text-[13px] text-text-3">Match a statement</span>
        </Tile>

        {/* Theme */}
        <motion.div {...enter(4)} className="card col-span-2 p-3.5">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-2 text-[14.5px] font-semibold text-text">
              <Palette size={19} weight="duotone" className="text-gold" aria-hidden /> Theme
            </span>
            <button type="button" onClick={() => push({ name: 'settings' })} className="hit relative -mr-1 flex h-9 items-center gap-1 rounded-full px-2.5 text-[14px] font-semibold text-gold hover:bg-gold-soft">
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
              className="card relative flex aspect-square flex-col items-center justify-center gap-1.5"
            >
              <span style={{ color: t.color }} aria-hidden>
                {t.icon}
              </span>
              <span className="text-[13px] font-semibold text-text-2" aria-hidden>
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
      <p className="mt-9 text-center text-[14px] text-text-3">
        <span className="gold-text font-serif text-[17px] font-semibold">InOutly</span> · Daily money tracker
      </p>
      <CurrencyPicker open={picking} onClose={() => setPicking(false)} />
    </div>
  );
}
