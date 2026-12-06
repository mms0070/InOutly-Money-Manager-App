import { ScreenHeader } from '../components/layout/TopBar';
import { AllSettings } from '../components/settings/SettingsBlocks';
import { useUI } from '../state/ui';

export function SettingsScreen() {
  const popScreen = useUI((s) => s.popScreen);
  return (
    <div className="pb-16">
      <ScreenHeader title="Settings" onBack={popScreen} />
      <div className="px-5">
        <div className="-mt-6">
          <AllSettings />
        </div>
        <p className="mt-8 text-center text-[12px] text-text-3">Changes are saved straight away.</p>
      </div>
    </div>
  );
}
