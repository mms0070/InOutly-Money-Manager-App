import { MagnifyingGlass, Moon, SpeakerHigh, Vibrate, CurrencyCircleDollar, Hash, CalendarBlank, Check } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { ListRow, SectionTitle, Switch } from '../components/ui/Controls';
import { Segmented } from '../components/ui/Segmented';
import { Sheet } from '../components/ui/Sheet';
import { useUI } from '../state/ui';
import { useSettings, useSetting, useFmt } from '../state/settings';
import { currencyName, currencySymbol, listCurrencies } from '../lib/money';
import { feedback } from '../lib/feedback';
import type { ThemeSetting } from '../db/types';

export function SettingsScreen() {
  const popScreen = useUI((s) => s.popScreen);
  const set = useSettings((s) => s.set);
  const currency = useSetting('currency');
  const numberStyle = useSetting('numberStyle');
  const weekStartsOn = useSetting('weekStartsOn');
  const theme = useSetting('theme');
  const sounds = useSetting('sounds');
  const volume = useSetting('volume');
  const haptics = useSetting('haptics');
  const fmt = useFmt();
  const [picking, setPicking] = useState(false);

  return (
    <div className="pb-16">
      <ScreenHeader title="Settings" onBack={popScreen} />
      <div className="px-5">
        <SectionTitle>Money</SectionTitle>
        <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
          <ListRow
            icon={<CurrencyCircleDollar size={20} weight="duotone" />}
            title="Currency"
            subtitle={`${currencyName(currency)} · e.g. ${fmt.money(123456789)}`}
            right={<span className="text-[14px] font-semibold text-text-2">{currency}</span>}
            onClick={() => setPicking(true)}
          />
          <div className="px-4 py-3">
            <p className="mb-2 flex items-center gap-2 text-[15px] font-medium text-text">
              <Hash size={18} className="text-gold" aria-hidden /> Number format
            </p>
            <Segmented
              label="Number format"
              size="sm"
              value={numberStyle}
              onChange={(v) => set('numberStyle', v)}
              options={[
                { value: 'intl', label: '1,250,000' },
                { value: 'lakh', label: '12,50,000' },
              ]}
            />
          </div>
          <div className="px-4 py-3">
            <p className="mb-2 flex items-center gap-2 text-[15px] font-medium text-text">
              <CalendarBlank size={18} className="text-gold" aria-hidden /> Week starts on
            </p>
            <Segmented
              label="Week starts on"
              size="sm"
              value={String(weekStartsOn) as '0' | '1' | '6'}
              onChange={(v) => set('weekStartsOn', Number(v) as 0 | 1 | 6)}
              options={[
                { value: '1', label: 'Monday' },
                { value: '6', label: 'Saturday' },
                { value: '0', label: 'Sunday' },
              ]}
            />
          </div>
        </div>

        <SectionTitle>Look & feel</SectionTitle>
        <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
          <div className="px-4 py-3">
            <p className="mb-2 flex items-center gap-2 text-[15px] font-medium text-text">
              <Moon size={18} className="text-gold" aria-hidden /> Theme
            </p>
            <Segmented<ThemeSetting>
              label="Theme"
              size="sm"
              value={theme}
              onChange={(v) => set('theme', v)}
              options={[
                { value: 'dark', label: 'Dark' },
                { value: 'light', label: 'Light' },
                { value: 'system', label: 'System' },
              ]}
            />
          </div>
          <ListRow icon={<SpeakerHigh size={20} weight="duotone" />} title="Sound effects" subtitle="Soft tones when you save, delete or undo" right={<Switch checked={sounds} onChange={(v) => set('sounds', v)} label="Sound effects" />} />
          {sounds && (
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="w-[56px] text-[13px] text-text-3">Volume</span>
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
            </div>
          )}
          <ListRow icon={<Vibrate size={20} weight="duotone" />} title="Vibration" subtitle="Gentle haptic feedback on key actions" right={<Switch checked={haptics} onChange={(v) => set('haptics', v)} label="Vibration" />} />
        </div>
      </div>
      <CurrencyPicker open={picking} onClose={() => setPicking(false)} />
    </div>
  );
}

function CurrencyPicker({ open, onClose }: { open: boolean; onClose: () => void }) {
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
