/**
 * Money helpers. All amounts are stored as integer MINOR units (paisa / cents):
 * Rs 1,234.56 is stored as 123456. Never use floating point for stored money.
 */

export type NumberStyle = 'intl' | 'lakh';

export interface MoneyFormat {
  currency: string;
  style: NumberStyle;
}

const SYMBOL_OVERRIDES: Record<string, string> = {
  PKR: 'Rs',
  INR: '₹',
  BDT: '৳',
  LKR: 'Rs',
  NPR: 'Rs',
  AED: 'AED',
  SAR: 'SAR',
};

/** Remembers answers: the browser's currency tables are slow to open. */
function remember(find: (code: string) => string): (code: string) => string {
  const known = new Map<string, string>();
  return (code) => {
    let v = known.get(code);
    if (v === undefined) known.set(code, (v = find(code)));
    return v;
  };
}

export const currencySymbol = remember((code) => {
  if (SYMBOL_OVERRIDES[code]) return SYMBOL_OVERRIDES[code];
  try {
    const parts = new Intl.NumberFormat('en', {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value ?? code;
  } catch {
    return code;
  }
});

export const currencyName = remember((code) => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'currency' }).of(code) ?? code;
  } catch {
    return code;
  }
});

export function listCurrencies(): string[] {
  try {
    const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('currency');
    if (list && list.length) return list;
  } catch {
    /* fall through */
  }
  return ['PKR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'INR', 'BDT', 'CAD', 'AUD', 'CNY', 'JPY', 'TRY', 'MYR'];
}

const numberFormatters = new Map<string, Intl.NumberFormat>();
function nf(style: NumberStyle, decimals: number): Intl.NumberFormat {
  const key = `${style}:${decimals}`;
  let f = numberFormatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(style === 'lakh' ? 'en-IN' : 'en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    numberFormatters.set(key, f);
  }
  return f;
}

/** Formats an absolute minor amount as a grouped number, hiding `.00`. */
export function formatNumber(minor: number, style: NumberStyle): string {
  const abs = Math.abs(minor);
  const decimals = abs % 100 === 0 ? 0 : 2;
  return nf(style, decimals).format(abs / 100);
}

/** `Rs 1,034,514.25` · negative values get a true minus sign: `−Rs 500`. */
export function formatMoney(minor: number, fmt: MoneyFormat, opts: { sign?: 'auto' | 'always' | 'never' } = {}): string {
  const sign = opts.sign ?? 'auto';
  const body = `${currencySymbol(fmt.currency)} ${formatNumber(minor, fmt.style)}`;
  if (sign === 'never') return body;
  if (minor < 0) return `−${body}`;
  if (sign === 'always' && minor > 0) return `+${body}`;
  return body;
}

/** Short form for tight spaces (calendar cells, chart axes): 1.2M / 12L / 3.4K. */
export function formatCompact(minor: number, style: NumberStyle): string {
  const v = Math.abs(minor) / 100;
  const sign = minor < 0 ? '−' : '';
  if (v < 1000) return sign + formatNumber(Math.abs(minor), style);
  if (style === 'lakh') {
    if (v >= 1e7) return `${sign}${trim(v / 1e7)}Cr`;
    if (v >= 1e5) return `${sign}${trim(v / 1e5)}L`;
    return `${sign}${trim(v / 1e3)}K`;
  }
  if (v >= 1e9) return `${sign}${trim(v / 1e9)}B`;
  if (v >= 1e6) return `${sign}${trim(v / 1e6)}M`;
  return `${sign}${trim(v / 1e3)}K`;
}

function trim(n: number): string {
  return n >= 100 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, '');
}

/** Converts a major-unit number (e.g. 1234.56) to minor units, rounding half away from zero. */
export function toMinor(major: number): number {
  return Math.round(major * 100 + (major >= 0 ? 1e-9 : -1e-9));
}

/** Parses user/file text like "1,234.56" or "1234" into minor units. Returns null if invalid. */
export function parseMinor(text: string): number | null {
  const cleaned = String(text).replace(/[,\s]/g, '').replace(/[^\d.\-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  if (!/^-?\d*(\.\d*)?$/.test(cleaned)) return null;
  const [intPart, frac = ''] = cleaned.replace('-', '').split('.');
  const minor = Number(intPart || '0') * 100 + Number((frac + '00').slice(0, 2));
  // Round on the third decimal, if any.
  const extra = frac.length > 2 && Number(frac[2]) >= 5 ? 1 : 0;
  const value = minor + extra;
  return cleaned.startsWith('-') ? -value : value;
}

/** Percentage change, or null when there is no base to compare against. */
export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}
