import { motion } from 'motion/react';
import { CaretRight, Check, CloudCheck, CloudSlash, ExclamationMark, GoogleDriveLogo, Warning } from '@phosphor-icons/react';
import { TONE_COLOR, type DriveStatus } from '../../backup/driveSession';

const soft = (c: string, pct = 14) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;

/** "CONNECTED" / "NOT CONNECTED" pill. */
export function DriveChip({ st, className = '' }: { st: DriveStatus; className?: string }) {
  const label = !st.configured ? 'Setup needed' : !st.connected ? 'Not connected' : st.failure ? 'Needs attention' : 'Connected';
  const color = !st.configured ? TONE_COLOR.off : !st.connected ? TONE_COLOR.warn : st.failure ? TONE_COLOR.fail : TONE_COLOR.ok;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[5px] text-[11px] font-bold uppercase tracking-[0.08em] ${className}`}
      style={{ color, background: soft(color) }}
    >
      <span className="relative flex size-2">
        {st.connected && !st.failure && <span className="absolute inset-0 animate-ping rounded-full opacity-60" style={{ background: color }} />}
        <span className="relative size-2 rounded-full" style={{ background: color }} />
      </span>
      {label}
    </span>
  );
}

/** Drive logo with a small status badge. */
export function DriveGlyph({ st, size = 48, ring = 'var(--surface)' }: { st: DriveStatus; size?: number; ring?: string }) {
  const color = TONE_COLOR[st.tone];
  const ok = st.connected && !st.failure;
  return (
    <span className="relative grid shrink-0 place-items-center rounded-2xl bg-surface-2 hairline" style={{ width: size, height: size }}>
      <GoogleDriveLogo size={Math.round(size * 0.56)} weight="duotone" className="text-gold" aria-hidden />
      <span
        className="absolute -bottom-1 -right-1 grid place-items-center rounded-full text-[var(--bg)]"
        style={{ width: size * 0.42, height: size * 0.42, background: color, boxShadow: `0 0 0 3px ${ring}` }}
        aria-hidden
      >
        {ok ? <Check size={size * 0.26} weight="bold" /> : <ExclamationMark size={size * 0.26} weight="bold" />}
      </span>
    </span>
  );
}

export function DriveToneIcon({ st, size = 22 }: { st: DriveStatus; size?: number }) {
  const color = TONE_COLOR[st.tone];
  const Icon = st.tone === 'ok' ? CloudCheck : st.tone === 'fail' ? Warning : CloudSlash;
  return <Icon size={size} weight="duotone" style={{ color }} aria-hidden />;
}

/** One-line Drive status used on Home and in the Backup hub. Opens the Google Drive screen. */
export function DriveStatusRow({ st, onClick, className = '' }: { st: DriveStatus; onClick: () => void; className?: string }) {
  const color = TONE_COLOR[st.tone];
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.985 }}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 text-left hairline hover:bg-surface-2 ${className}`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: soft(color) }}>
        <DriveToneIcon st={st} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold text-text">{st.headline}</span>
        <span className="block truncate text-[12.5px] text-text-3">{st.detail}</span>
      </span>
      <CaretRight size={16} className="shrink-0 text-text-3" aria-hidden />
    </motion.button>
  );
}
