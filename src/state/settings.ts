import { create } from 'zustand';
import { useMemo } from 'react';
import { loadSettings, saveSetting } from '../db/repo';
import { DEFAULT_SETTINGS, type Settings } from '../db/types';
import { currencySymbol, formatCompact, formatMoney, formatNumber } from '../lib/money';

interface SettingsState {
  s: Settings;
  ready: boolean;
  load: () => Promise<void>;
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
}

export const useSettings = create<SettingsState>((set) => ({
  s: DEFAULT_SETTINGS,
  ready: false,
  load: async () => set({ s: await loadSettings(), ready: true }),
  set: (key, value) => {
    set((st) => ({ s: { ...st.s, [key]: value } }));
    void saveSetting(key, value);
  },
}));

export function useSetting<K extends keyof Settings>(key: K): Settings[K] {
  return useSettings((st) => st.s[key]);
}

export interface Fmt {
  money: (minor: number, sign?: 'auto' | 'always' | 'never') => string;
  num: (minor: number) => string;
  /** Money in, `+1,250`. Zero has no sign. */
  plus: (minor: number) => string;
  /** Money out, `−1,250`. Zero has no sign. */
  minus: (minor: number) => string;
  compact: (minor: number) => string;
  symbol: string;
}

/** Money formatters bound to the user's currency + number style. */
export function useFmt(): Fmt {
  const currency = useSetting('currency');
  const style = useSetting('numberStyle');
  return useMemo(
    () => ({
      money: (m, sign) => formatMoney(m, { currency, style }, { sign }),
      num: (m) => formatNumber(m, style),
      plus: (m) => (m === 0 ? '0' : `+${formatNumber(m, style)}`),
      minus: (m) => (m === 0 ? '0' : `−${formatNumber(m, style)}`),
      compact: (m) => formatCompact(m, style),
      symbol: currencySymbol(currency),
    }),
    [currency, style],
  );
}
