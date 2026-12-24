import { CaretLeft } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { IconButton } from '../ui/Button';

/** Header for top-level tabs. Clear at the top of the page, solid once content scrolls under it. */
export function TopBar({ title, eyebrow, actions }: { title: ReactNode; eyebrow?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="safe-top topbar sticky top-0 z-30">
      <div className="relative flex min-h-[64px] items-center gap-1 pl-5 pr-3 pt-2">
        <div className="min-w-0 flex-1">
          {eyebrow && <p className="text-[13px] font-medium text-text-3">{eyebrow}</p>}
          <h1 className="truncate font-serif text-[28px] font-semibold leading-tight tracking-[-0.01em] text-text">{title}</h1>
        </div>
        {actions}
      </div>
    </header>
  );
}

/** Header for pushed (secondary) screens, with a back button. */
export function ScreenHeader({ title, onBack, actions }: { title: ReactNode; onBack: () => void; actions?: ReactNode }) {
  return (
    <header className="safe-top topbar sticky top-0 z-30">
      <div className="relative flex h-[60px] items-center gap-1 px-2">
        <IconButton label="Back" onClick={onBack}>
          <CaretLeft size={22} weight="bold" />
        </IconButton>
        <h1 className="min-w-0 flex-1 truncate font-serif text-[21px] font-semibold text-text">{title}</h1>
        {actions}
      </div>
    </header>
  );
}
