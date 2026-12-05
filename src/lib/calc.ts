/**
 * Tiny safe calculator for the amount pad: numbers, + − × ÷ and decimals.
 * No eval(). Standard precedence (× ÷ before + −). Returns null when invalid.
 */

type Tok = { t: 'n'; v: number } | { t: 'op'; v: '+' | '-' | '*' | '/' };

const OPS = new Set(['+', '-', '*', '/']);

export function normalizeExpr(expr: string): string {
  return expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
}

function tokenize(src: string): Tok[] | null {
  const s = normalizeExpr(src).replace(/\s+/g, '');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/[\d.]/.test(c)) {
      let j = i;
      while (j < s.length && /[\d.]/.test(s[j])) j++;
      const raw = s.slice(i, j);
      if ((raw.match(/\./g) ?? []).length > 1 || raw === '.') return null;
      out.push({ t: 'n', v: Number(raw) });
      i = j;
    } else if (OPS.has(c)) {
      out.push({ t: 'op', v: c as '+' | '-' | '*' | '/' });
      i++;
    } else {
      return null;
    }
  }
  return out;
}

export function evaluate(expr: string): number | null {
  const toks = tokenize(expr);
  if (!toks || toks.length === 0) return null;
  // Allow a trailing operator while typing ("1200+") by dropping it.
  while (toks.length && toks[toks.length - 1].t === 'op') toks.pop();
  if (!toks.length || toks[0].t !== 'n') return null;
  for (let k = 1; k < toks.length; k++) if (toks[k].t === toks[k - 1].t) return null;

  // First pass: * and /
  const stack: Tok[] = [toks[0]];
  for (let k = 1; k < toks.length; k += 2) {
    const op = toks[k] as Extract<Tok, { t: 'op' }>;
    const num = toks[k + 1] as Extract<Tok, { t: 'n' }>;
    if (op.v === '*' || op.v === '/') {
      const prev = stack.pop() as Extract<Tok, { t: 'n' }>;
      if (op.v === '/' && num.v === 0) return null;
      stack.push({ t: 'n', v: op.v === '*' ? prev.v * num.v : prev.v / num.v });
    } else {
      stack.push(op, num);
    }
  }
  // Second pass: + and -
  let result = (stack[0] as Extract<Tok, { t: 'n' }>).v;
  for (let k = 1; k < stack.length; k += 2) {
    const op = stack[k] as Extract<Tok, { t: 'op' }>;
    const num = (stack[k + 1] as Extract<Tok, { t: 'n' }>).v;
    result = op.v === '+' ? result + num : result - num;
  }
  return Number.isFinite(result) ? Math.round(result * 100) / 100 : null;
}

export function hasOperator(expr: string): boolean {
  return /[+\-*/×÷−]/.test(expr.slice(1));
}
