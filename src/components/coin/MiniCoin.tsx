import coinDark from '../../assets/coin-dark.webp';
import type { CoinMoment } from '../../state/coin';

/** A small coin tossed once, glowing green for money in and red for money out. */
export function MiniCoin({ moment, size = 40 }: { moment: CoinMoment; size?: number }) {
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size, perspective: 260 }} aria-hidden>
      <span className="coin-ring absolute inset-0 rounded-full" style={{ boxShadow: `0 0 0 1.5px var(--${moment}), 0 0 16px var(--${moment})` }} />
      <img src={coinDark} alt="" draggable={false} className="coin-toss size-full" />
    </span>
  );
}
