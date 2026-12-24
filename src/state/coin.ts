/** Announces money moments (an entry was saved) so the coin on screen can react to them. */
export type CoinMoment = 'in' | 'out' | 'transfer';
type Listener = (m: CoinMoment) => void;

const listeners = new Set<Listener>();

export function onCoinMoment(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function coinMoment(m: CoinMoment): void {
  for (const fn of listeners) fn(m);
}
