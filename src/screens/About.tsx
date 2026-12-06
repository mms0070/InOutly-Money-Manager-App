import { ArrowSquareOut, CloudCheck, DeviceMobile, EnvelopeSimple, LockKey, ShieldCheck } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { useUI } from '../state/ui';

export const PRIVACY_POLICY_URL = 'https://mms0070.github.io/InOutly-Money-Manager-App/privacy-policy.html';
export const SUPPORT_EMAIL = 'musabsultan4553@gmail.com';

export function AboutScreen() {
  const popScreen = useUI((s) => s.popScreen);
  return (
    <div className="pb-16">
      <ScreenHeader title="About" onBack={popScreen} />
      <div className="px-5">
        <div className="rounded-[28px] p-6 text-center hairline" style={{ background: 'linear-gradient(150deg, var(--hero-from), var(--hero-to))' }}>
          <p className="gold-text font-serif text-[40px] font-semibold">InOutly</p>
          <p className="text-[12px] uppercase tracking-[0.3em] text-text-3">Daily Money Tracker</p>
          <p className="mt-3 text-[13px] text-text-3">Version 1.0.0</p>
        </div>
        <div className="mt-4 space-y-2.5">
          <Point icon={<DeviceMobile size={20} weight="duotone" />} title="Your data stays on your phone" body="Everything is stored on this device and works without internet." />
          <Point icon={<CloudCheck size={20} weight="duotone" />} title="Backups only where you choose" body="Google Drive backups go to a private app folder in your own Drive. InOutly has no servers." />
          <Point icon={<ShieldCheck size={20} weight="duotone" />} title="No ads, no tracking" body="InOutly is free and does not collect analytics." />
          <Point
            icon={<LockKey size={20} weight="duotone" />}
            title="Privacy policy"
            body="What InOutly stores, where backups go, and your choices."
            href={PRIVACY_POLICY_URL}
          />
          <Point icon={<EnvelopeSimple size={20} weight="duotone" />} title="Contact" body={SUPPORT_EMAIL} href={`mailto:${SUPPORT_EMAIL}?subject=InOutly`} />
        </div>
      </div>
    </div>
  );
}

function Point({ icon, title, body, href }: { icon: ReactNode; title: string; body: string; href?: string }) {
  const inner = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gold-soft text-gold">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium text-text">{title}</span>
        <span className="mt-0.5 block break-words text-[13px] leading-relaxed text-text-3">{body}</span>
      </span>
      {href && <ArrowSquareOut size={18} className="mt-0.5 shrink-0 text-text-3" aria-hidden />}
    </>
  );
  if (!href) return <div className="flex gap-3 rounded-2xl bg-surface p-4 hairline">{inner}</div>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="flex gap-3 rounded-2xl bg-surface p-4 hairline transition-colors hover:bg-surface-2">
      {inner}
    </a>
  );
}
