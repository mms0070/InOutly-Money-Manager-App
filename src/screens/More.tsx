import { motion } from 'motion/react';
import { CloudArrowUp, DownloadSimple, GearSix, Info, Scales, SquaresFour, Tag, Trash, Wallet } from '@phosphor-icons/react';
import { TopBar } from '../components/layout/TopBar';
import { ListRow, SectionTitle } from '../components/ui/Controls';
import { useUI } from '../state/ui';
import { useData } from '../state/data';
import { useFmt } from '../state/settings';

export function MoreScreen() {
  const push = useUI((s) => s.push);
  const { activeAccounts, categories, trash, ledger } = useData();
  const fmt = useFmt();
  const groups = [
    {
      title: 'Money',
      items: [
        { icon: <Wallet size={20} weight="duotone" />, title: 'Accounts', subtitle: `${activeAccounts.length} accounts · ${fmt.money(ledger.totalNow)}`, go: () => push({ name: 'accounts' }) },
        { icon: <Tag size={20} weight="duotone" />, title: 'Categories', subtitle: `${categories.filter((c) => !c.archived).length} categories`, go: () => push({ name: 'categories' }) },
        { icon: <Scales size={20} weight="duotone" />, title: 'Balance Check', subtitle: 'Match your balance with a bank statement', go: () => push({ name: 'balance-check' }) },
      ],
    },
    {
      title: 'Data',
      items: [
        { icon: <CloudArrowUp size={20} weight="duotone" />, title: 'Backup & Restore', subtitle: 'Google Drive, backup file, Excel', go: () => push({ name: 'backup' }) },
        { icon: <DownloadSimple size={20} weight="duotone" />, title: 'Import from Money Manager', subtitle: 'Bring over your history from the Excel export', go: () => push({ name: 'import' }) },
        { icon: <Trash size={20} weight="duotone" />, title: 'Trash', subtitle: trash.length ? `${trash.length} deleted entr${trash.length === 1 ? 'y' : 'ies'}` : 'Empty', go: () => push({ name: 'trash' }) },
      ],
    },
    {
      title: 'App',
      items: [
        { icon: <GearSix size={20} weight="duotone" />, title: 'Settings', subtitle: 'Currency, theme, sounds', go: () => push({ name: 'settings' }) },
        { icon: <Info size={20} weight="duotone" />, title: 'About InOutly', subtitle: 'Version, privacy', go: () => push({ name: 'about' }) },
      ],
    },
  ];
  return (
    <div className="pb-32">
      <TopBar title="More" eyebrow={<span className="inline-flex items-center gap-1"><SquaresFour size={12} weight="fill" aria-hidden /> Everything else</span>} />
      <div className="px-5">
        {groups.map((g, gi) => (
          <motion.section key={g.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { delay: gi * 0.05 } }}>
            <SectionTitle>{g.title}</SectionTitle>
            <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
              {g.items.map((it) => (
                <ListRow key={it.title} icon={it.icon} title={it.title} subtitle={it.subtitle} onClick={it.go} />
              ))}
            </div>
          </motion.section>
        ))}
        <p className="mt-8 text-center font-serif text-[15px] text-text-3">
          <span className="gold-text font-semibold">InOutly</span> · Daily Money Tracker
        </p>
      </div>
    </div>
  );
}
