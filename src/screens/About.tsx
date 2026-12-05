import { CloudCheck, DeviceMobile, LockKey, ShieldCheck } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { useUI } from '../state/ui';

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
          <Point icon={<LockKey size={20} weight="duotone" />} title="Privacy policy" body="The full policy will be published with the Play Store release." />
        </div>
      </div>
    </div>
  );
}

function Point({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <div className="flex gap-3 rounded-2xl bg-surface p-4 hairline">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gold-soft text-gold">{icon}</span>
      <span>
        <span className="block text-[15px] font-medium text-text">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-text-3">{body}</span>
      </span>
    </div>
  );
}
