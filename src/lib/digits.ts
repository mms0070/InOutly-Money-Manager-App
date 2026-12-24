/** One character of a money figure, with a key that stays the same while the figure changes. */
export interface Glyph {
  key: string;
  ch: string;
  kind: 'prefix' | 'digit' | 'sep' | 'dot' | 'decimal';
}

/**
 * Splits "Rs 1,034,514.25" into glyphs for rolling digits. Whole digits are keyed by their place
 * (units, tens, hundreds…), so going from 999 to 1,000 rolls each digit in place and adds one.
 */
export function splitFigure(text: string): Glyph[] {
  const m = /^(\D*)([\d,]+)(?:\.(\d+))?$/.exec(text);
  if (!m) return [{ key: 'text', ch: text, kind: 'prefix' }];
  const [, prefix, whole, decimals = ''] = m;
  const out: Glyph[] = [];
  if (prefix) out.push({ key: 'prefix', ch: prefix.trimEnd(), kind: 'prefix' });
  let place = whole.replace(/,/g, '').length;
  for (const ch of whole) {
    if (ch === ',') out.push({ key: `s${place}`, ch, kind: 'sep' });
    else out.push({ key: `i${--place}`, ch, kind: 'digit' });
  }
  if (decimals) {
    out.push({ key: 'dot', ch: '.', kind: 'dot' });
    [...decimals].forEach((ch, i) => out.push({ key: `d${i}`, ch, kind: 'decimal' }));
  }
  return out;
}

/** Roughly how wide the figure is in ems, used to fit long balances into the card. */
export function figureEms(glyphs: readonly Glyph[]): number {
  const small = 0.58;
  return glyphs.reduce((w, g) => {
    if (g.kind === 'digit') return w + 0.62;
    if (g.kind === 'sep') return w + 0.26;
    if (g.kind === 'dot') return w + 0.26 * small;
    if (g.kind === 'decimal') return w + 0.62 * small;
    return w + (g.ch.length * 0.62 + 0.4) * small;
  }, 0);
}

/** Roughly how wide plain figure text is in ems, used to shrink long amounts instead of cutting them off. */
export function textEms(text: string): number {
  return [...text].reduce((w, ch) => w + (/[.,\s]/.test(ch) ? 0.28 : 0.62), 0);
}
