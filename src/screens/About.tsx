import { ArrowSquareOut, CloudCheck, DeviceMobile, EnvelopeSimple, LockKey, ShieldCheck } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { useUI } from '../state/ui';
import { Coin } from '../components/coin/Coin';
import { Engraving } from '../components/ui/Engraving';

export const PRIVACY_POLICY_URL = 'https://mms0070.github.io/InOutly-Money-Manager-App/privacy-policy.html';
export const SUPPORT_EMAIL = 'musabsultan4553@gmail.com';

export function AboutScreen() {
  const popScreen = useUI((s) => s.popScreen);
  return (
    <div className="pb-16">
      <ScreenHeader title="About" onBack={popScreen} />
      <div className="px-5">
        <div className="card-gold relative overflow-hidden rounded-[28px] px-6 pb-6 pt-5 text-center">
          <Engraving pattern="medallion" className="left-1/2 top-[88px] size-[460px] -translate-x-1/2 -translate-y-1/2" />
          <Coin size={136} interactive delay={350} className="mx-auto" />
          <p className="gold-text relative mt-3 font-serif text-[40px] font-semibold leading-tight">InOutly</p>
          <p className="relative mt-0.5 text-[15px] text-text-2">Daily money tracker</p>
          <p className="relative mt-2 text-[13.5px] text-text-3">Version 1.0.0</p>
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
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gold-soft text-gold">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium text-text">{title}</span>
        <span className="mt-0.5 block break-words text-[14px] leading-relaxed text-text-3">{body}</span>
      </span>
      {href && <ArrowSquareOut size={18} className="mt-0.5 shrink-0 text-text-3" aria-hidden />}
    </>
  );
  if (!href) return <div className="card flex gap-3 p-4">{inner}</div>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="card flex gap-3 p-4">
      {inner}
    </a>
  );
}
