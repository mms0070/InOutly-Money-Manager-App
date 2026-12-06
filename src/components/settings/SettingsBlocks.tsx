import { motion } from 'motion/react';
import { Check, MagnifyingGlass, SpeakerHigh, SpeakerSlash, Vibrate } from '@phosphor-icons/react';
import { useMemo, useState, type ReactNode } from 'react';
import { Sheet } from '../ui/Sheet';
import { useSettings, useSetting, useFmt } from '../../state/settings';
import { currencyName, currencySymbol, listCurrencies } from '../../lib/money';
import { feedback } from '../../lib/feedback';
import { press } from '../../lib/motion';
import type { ThemeSetting } from '../../db/types';

/** Serif section heading used by the redesigned settings. */
export function BlockTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 px-0.5">
      <h2 className="font-serif text-[19px] font-semibold text-text">{children}</h2>
      {hint && <p className="mt-0.5 text-[12.5px] text-text-3">{hint}</p>}
    </div>
  );
}

/* ------------------------------ Theme ------------------------------- */

const PALETTES = {
  dark: { bg: '#0a0a0c', card: '#1a1a1f', line: '#34343c', gold: '#e2c27d' },
  light: { bg: '#f6f3ec', card: '#ffffff', line: '#ddd5c6', gold: '#8c6a22' },
};

function MiniScreen({ p }: { p: (typeof PALETTES)['dark'] }) {
  return (
    <div className="absolute inset-0 flex flex-col gap-1 p-1.5" style={{ background: p.bg }}>
      <div className="h-1.5 w-7 rounded-full" style={{ background: p.gold }} />
      <div className="rounded-md p-1" style={{ background: p.card }}>
        <div className="h-1 w-9 rounded-full" style={{ background: p.line }} />
        <div className="mt-1 h-1 w-5 rounded-full" style={{ background: p.gold }} />
      </div>
      <div className="flex-1 rounded-md" style={{ background: p.card }} />
    </div>
  );
}

/** Small picture of the app in that theme. */
export function ThemePreview({ kind, height }: { kind: ThemeSetting; height: number }) {
  return (
    <div className="relative overflow-hidden rounded-xl" style={{ height, boxShadow: 'inset 0 0 0 1px rgba(128,128,128,0.28)' }} aria-hidden>
      {kind === 'system' ? (
        <>
          <MiniScreen p={PALETTES.dark} />
          <div className="absolute inset-0" style={{ clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' }}>
            <MiniScreen p={PALETTES.light} />
          </div>
        </>
      ) : (
        <MiniScreen p={PALETTES[kind]} />
      )}
    </div>
  );
}

const THEMES: { value: ThemeSetting; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'Auto' },
];

export function RadioDot({ on }: { on: boolean }) {
  return (
    <span className={`grid size-[18px] shrink-0 place-items-center rounded-full border-2 ${on ? 'border-gold' : 'border-[var(--border-strong)]'}`} aria-hidden>
      {on && <span className="size-2 rounded-full bg-gold" />}
    </span>
  );
}

/** Three tappable theme previews. */
export function ThemePicker({ height = 86, className = '' }: { height?: number; className?: string }) {
  const theme = useSetting('theme');
  const set = useSettings((s) => s.set);
  return (
    <div role="radiogroup" aria-label="Theme" className={`grid grid-cols-3 gap-2.5 ${className}`}>
      {THEMES.map((t) => {
        const on = theme === t.value;
        return (
          <motion.button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={on}
            whileTap={press}
            onClick={() => {
              feedback('toggle');
              set('theme', t.value);
            }}
            className={`rounded-[18px] p-2 text-left transition-colors ${on ? 'bg-gold-soft shadow-[inset_0_0_0_2px_var(--gold)]' : 'bg-surface-2 hairline'}`}
          >
            <ThemePreview kind={t.value} height={height} />
            <span className="mt-2 flex items-center justify-between px-0.5">
              <span className={`text-[13px] font-semibold ${on ? 'text-text' : 'text-text-2'}`}>{t.label}</span>
              <RadioDot on={on} />
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}

/* --------------------------- Sound & touch -------------------------- */

/** A big square switch: gold when on. */
export function ToggleTile({ icon, label, on, onChange, className = '' }: { icon: ReactNode; label: string; on: boolean; onChange: (v: boolean) => void; className?: string }) {
  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      whileTap={press}
      onClick={() => {
        onChange(!on);
        feedback('toggle');
      }}
      className={`flex min-h-[108px] flex-col justify-between rounded-[20px] p-3.5 text-left transition-colors duration-200 ${on ? 'gold-fill shadow-[0_12px_28px_-16px_rgba(226,194,125,0.7)]' : 'bg-surface-2 text-text hairline'} ${className}`}
    >
      <span className={`grid size-10 place-items-center rounded-full ${on ? 'bg-black/12' : 'bg-surface-3 text-text-2'}`}>{icon}</span>
      <span>
        <span className="block text-[15px] font-semibold">{label}</span>
        <span className={`block text-[12px] font-medium ${on ? 'text-[#1a1406]/70' : 'text-text-3'}`}>{on ? 'On' : 'Off'}</span>
      </span>
    </motion.button>
  );
}

export function SoundTile({ className }: { className?: string }) {
  const sounds = useSetting('sounds');
  const set = useSettings((s) => s.set);
  return (
    <ToggleTile
      className={className}
      label="Sounds"
      on={sounds}
      onChange={(v) => set('sounds', v)}
      icon={sounds ? <SpeakerHigh size={21} weight="fill" /> : <SpeakerSlash size={21} weight="fill" />}
    />
  );
}

export function VibrationTile({ className }: { className?: string }) {
  const haptics = useSetting('haptics');
  const set = useSettings((s) => s.set);
  return <ToggleTile className={className} label="Vibration" on={haptics} onChange={(v) => set('haptics', v)} icon={<Vibrate size={21} weight="fill" />} />;
}

export function VolumeSlider() {
  const volume = useSetting('volume');
  const set = useSettings((s) => s.set);
  return (
    <div className="mt-2.5 flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 hairline">
      <SpeakerHigh size={18} weight="duotone" className="shrink-0 text-gold" aria-hidden />
      <span className="text-[13px] font-medium text-text-2">Volume</span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={volume}
        aria-label="Sound volume"
        onChange={(e) => set('volume', Number(e.target.value))}
        onPointerUp={() => feedback('in')}
        onKeyUp={() => feedback('in')}
        className="h-2 flex-1 accent-[var(--gold)]"
      />
      <span className="tnum w-9 text-right text-[12.5px] font-semibold text-text-2">{Math.round(volume * 100)}%</span>
    </div>
  );
}

/** Sounds + Vibration tiles, and the volume slider while sounds are on. */
export function FeelBlock() {
  const sounds = useSetting('sounds');
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <SoundTile />
        <VibrationTile />
      </div>
      {sounds && <VolumeSlider />}
    </>
  );
}

/* ------------------------------- Money ------------------------------ */

/** Big currency card; opens the currency list. */
export function CurrencyCard({ onOpen, compact }: { onOpen: () => void; compact?: boolean }) {
  const currency = useSetting('currency');
  const fmt = useFmt();
  const symbol = currencySymbol(currency);
  return (
    <motion.button type="button" whileTap={press} onClick={onOpen} className={`flex w-full items-center gap-3.5 rounded-[20px] bg-surface-2 text-left hairline ${compact ? 'p-3' : 'p-4'}`}>
      <span
        className={`grid shrink-0 place-items-center rounded-2xl gold-fill font-serif font-bold ${compact ? 'size-12' : 'size-14'}`}
        style={{ fontSize: symbol.length > 2 ? 15 : symbol.length > 1 ? 19 : 24 }}
        aria-hidden
      >
        {symbol}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-text-3">Currency</span>
        <span className="block truncate text-[16px] font-semibold text-text">{currencyName(currency)}</span>
        <span className="tnum block truncate text-[12.5px] text-text-3">e.g. {fmt.money(123456789)}</span>
      </span>
      <span className="rounded-full bg-surface-3 px-2.5 py-1 text-[12px] font-bold tracking-wide text-text-2">{currency}</span>
    </motion.button>
  );
}

export function ChipGroup<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; sub?: string }[]; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="mb-2 text-[12.5px] font-medium text-text-3">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex gap-2">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <motion.button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              whileTap={press}
              onClick={() => {
                feedback('toggle');
                onChange(o.value);
              }}
              className={`flex min-h-11 flex-1 flex-col items-center justify-center rounded-2xl px-2 py-1.5 transition-colors ${on ? 'gold-fill' : 'bg-surface-3 text-text-2'}`}
            >
              <span className="tnum text-[14px] font-semibold">{o.label}</span>
              {o.sub && <span className={`text-[10.5px] font-medium ${on ? 'text-[#1a1406]/70' : 'text-text-3'}`}>{o.sub}</span>}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

/** Number format + week start chips. */
export function FormatBlock() {
  const numberStyle = useSetting('numberStyle');
  const weekStartsOn = useSetting('weekStartsOn');
  const set = useSettings((s) => s.set);
  return (
    <div className="mt-2.5 space-y-4 rounded-[20px] bg-surface-2 p-4 hairline">
      <ChipGroup
        label="Number format"
        value={numberStyle}
        onChange={(v) => set('numberStyle', v)}
        options={[
          { value: 'intl', label: '1,250,000', sub: 'International' },
          { value: 'lakh', label: '12,50,000', sub: 'Lakh' },
        ]}
      />
      <ChipGroup
        label="Week starts on"
        value={String(weekStartsOn) as '0' | '1' | '6'}
        onChange={(v) => set('weekStartsOn', Number(v) as 0 | 1 | 6)}
        options={[
          { value: '1', label: 'Monday' },
          { value: '6', label: 'Saturday' },
          { value: '0', label: 'Sunday' },
        ]}
      />
    </div>
  );
}

export function CurrencyPicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const set = useSettings((s) => s.set);
  const current = useSetting('currency');
  const [q, setQ] = useState('');
  const all = useMemo(() => {
    const popular = ['PKR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'INR', 'CAD', 'AUD'];
    const list = listCurrencies().map((c) => ({ code: c, name: currencyName(c), symbol: currencySymbol(c) }));
    return list.sort((a, b) => (popular.indexOf(a.code) + 1 || 99) - (popular.indexOf(b.code) + 1 || 99) || a.name.localeCompare(b.name));
  }, []);
  const filtered = all.filter((c) => !q || c.code.toLowerCase().includes(q.toLowerCase()) || c.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <Sheet open={open} onClose={onClose} title="Currency" size="full">
      <label className="sticky top-0 z-10 -mx-5 mb-2 flex items-center gap-2 bg-[var(--glass)] px-5 pb-2 backdrop-blur-xl">
        <MagnifyingGlass size={18} className="text-text-3" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search currency" aria-label="Search currency" className="h-11 flex-1 rounded-xl bg-surface-2 px-3 text-[16px] outline-none hairline" />
      </label>
      <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-surface hairline">
        {filtered.map((c) => (
          <button
            key={c.code}
            type="button"
            onClick={() => {
              set('currency', c.code);
              feedback('toggle');
              onClose();
            }}
            className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left hover:bg-surface-2"
          >
            <span className="w-12 text-[14px] font-semibold text-text">{c.code}</span>
            <span className="flex-1 truncate text-[14px] text-text-2">{c.name}</span>
            <span className="text-[14px] text-text-3">{c.symbol}</span>
            {c.code === current && <Check size={18} weight="bold" className="text-gold" aria-label="Selected" />}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** Everything on the Settings page, also shown inline by the Hub layout of More. */
export function AllSettings() {
  const [picking, setPicking] = useState(false);
  return (
    <>
      <BlockTitle hint="How InOutly looks">Appearance</BlockTitle>
      <ThemePicker />
      <BlockTitle hint="Feedback when you save, delete or undo">Sound & touch</BlockTitle>
      <FeelBlock />
      <BlockTitle hint="How amounts and weeks are shown">Money</BlockTitle>
      <CurrencyCard onOpen={() => setPicking(true)} />
      <FormatBlock />
      <CurrencyPicker open={picking} onClose={() => setPicking(false)} />
    </>
  );
}
