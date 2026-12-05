import { motion } from 'motion/react';
import { Archive, BookOpenText, Plus, Scales } from '@phosphor-icons/react';
import { useState } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { Button, IconButton } from '../components/ui/Button';
import { Field } from '../components/ui/Controls';
import { Segmented } from '../components/ui/Segmented';
import { Sheet } from '../components/ui/Sheet';
import { TintIcon } from '../components/ui/Money';
import { useData } from '../state/data';
import { useFmt } from '../state/settings';
import { useUI } from '../state/ui';
import { saveAccount } from '../db/repo';
import type { Account, AccountKind } from '../db/types';
import { parseMinor } from '../lib/money';
import { PALETTE } from '../lib/icons';
import { toast } from '../state/toast';
import { feedback } from '../lib/feedback';

const KIND_ICON: Record<AccountKind, string> = { cash: 'cash', bank: 'bank', wallet: 'mobile', card: 'card', other: 'wallet' };

export function AccountsScreen() {
  const { accounts, ledger } = useData();
  const fmt = useFmt();
  const popScreen = useUI((s) => s.popScreen);
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const active = accounts.filter((a) => !a.archived);
  const archived = accounts.filter((a) => a.archived);

  return (
    <div className="pb-16">
      <ScreenHeader
        title="Accounts"
        onBack={popScreen}
        actions={
          <IconButton label="Add account" onClick={() => setEditing('new')}>
            <Plus size={22} weight="bold" />
          </IconButton>
        }
      />
      <div className="px-5">
        <div className="rounded-[var(--radius-card)] bg-gold-soft px-5 py-4 hairline">
          <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-text-3">Total across accounts</p>
          <p className="tnum mt-1 text-[28px] font-semibold text-text">{fmt.money(ledger.totalNow)}</p>
        </div>
        <div className="mt-4 divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
          {active.map((a, i) => (
            <motion.button
              key={a.id}
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0, transition: { delay: i * 0.04 } }}
              onClick={() => setEditing(a)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-2"
            >
              <TintIcon icon={a.icon} color={a.color} size={42} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15.5px] font-medium text-text">{a.name}</span>
                <span className="block text-[12.5px] capitalize text-text-3">
                  {a.kind} · opening {fmt.money(a.openingBalance)}
                </span>
              </span>
              <span className="tnum text-[15.5px] font-semibold text-text">{fmt.money(ledger.byAccountNow.get(a.id) ?? 0)}</span>
            </motion.button>
          ))}
        </div>
        {archived.length > 0 && (
          <>
            <p className="mb-2 mt-6 px-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-3">Archived</p>
            <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface opacity-75 hairline">
              {archived.map((a) => (
                <button key={a.id} type="button" onClick={() => setEditing(a)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2">
                  <TintIcon icon={a.icon} color={a.color} size={36} />
                  <span className="flex-1 text-[15px] text-text-2">{a.name}</span>
                  <span className="tnum text-[14px] text-text-3">{fmt.money(ledger.byAccountNow.get(a.id) ?? 0)}</span>
                </button>
              ))}
            </div>
          </>
        )}
        <p className="mt-4 px-1 text-[12.5px] leading-relaxed text-text-3">
          Move money between accounts with a <span className="font-semibold text-text-2">Transfer</span> entry — it changes both balances but isn't counted as money in or out.
        </p>
      </div>
      <AccountSheet value={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function AccountSheet({ value, onClose }: { value: Account | 'new' | null; onClose: () => void }) {
  return (
    <Sheet open={!!value} onClose={onClose} title={value === 'new' ? 'New account' : value ? value.name : ''}>
      {value && <AccountForm key={value === 'new' ? 'new' : value.id} value={value} onDone={onClose} />}
    </Sheet>
  );
}

function AccountForm({ value, onDone }: { value: Account | 'new'; onDone: () => void }) {
  const isNew = value === 'new';
  const fmt = useFmt();
  const { ledger } = useData();
  const setScope = useUI((s) => s.setScope);
  const setTab = useUI((s) => s.setTab);
  const push = useUI((s) => s.push);
  const [name, setName] = useState(isNew ? '' : value.name);
  const [kind, setKind] = useState<AccountKind>(isNew ? 'bank' : value.kind);
  const [color, setColor] = useState(isNew ? PALETTE[0] : value.color);
  const [opening, setOpening] = useState(isNew ? '' : value.openingBalance ? String(value.openingBalance / 100) : '');
  const [error, setError] = useState('');

  const submit = async () => {
    if (!name.trim()) return setError('Give the account a name');
    const ob = opening.trim() ? parseMinor(opening) : 0;
    if (ob === null) return setError('Opening balance must be a number');
    await saveAccount({ ...(isNew ? {} : { id: value.id }), name: name.trim(), kind, icon: KIND_ICON[kind], color, openingBalance: ob });
    feedback('success');
    toast({ message: isNew ? 'Account added' : 'Account updated', tone: 'success' });
    onDone();
  };

  const toggleArchive = async () => {
    if (isNew) return;
    await saveAccount({ id: value.id, name: value.name, archived: !value.archived });
    toast({ message: value.archived ? 'Account restored' : 'Account archived — its history is kept' });
    onDone();
  };

  return (
    <div className="space-y-4 pb-2">
      {!isNew && (
        <div className="rounded-2xl bg-surface-2 px-4 py-3">
          <p className="text-[12px] text-text-3">Current balance</p>
          <p className="tnum text-[22px] font-semibold text-text">{fmt.money(ledger.byAccountNow.get(value.id) ?? 0)}</p>
        </div>
      )}
      <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Meezan Bank" maxLength={40} error={error && !name.trim() ? error : undefined} />
      <div>
        <p className="mb-1.5 text-[13px] font-medium text-text-2">Type</p>
        <Segmented<AccountKind>
          label="Account type"
          size="sm"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'cash', label: 'Cash' },
            { value: 'bank', label: 'Bank' },
            { value: 'wallet', label: 'Wallet' },
            { value: 'card', label: 'Card' },
            { value: 'other', label: 'Other' },
          ]}
        />
      </div>
      <Field
        label="Opening balance"
        inputMode="decimal"
        value={opening}
        onChange={(e) => setOpening(e.target.value)}
        placeholder="0"
        hint="The balance before your first entry in this account."
        error={error && name.trim() ? error : undefined}
      />
      <div>
        <p className="mb-1.5 text-[13px] font-medium text-text-2">Colour</p>
        <div className="flex flex-wrap gap-2">
          {PALETTE.map((c) => (
            <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={c === color} onClick={() => setColor(c)} className={`size-10 rounded-full transition-transform ${c === color ? 'scale-110 ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--surface)]' : ''}`} style={{ backgroundColor: c }} />
          ))}
        </div>
      </div>
      <Button variant="gold" size="lg" block onClick={() => void submit()}>
        {isNew ? 'Add account' : 'Save'}
      </Button>
      {!isNew && (
        <div className="grid grid-cols-3 gap-2">
          <Button
            variant="solid"
            size="sm"
            icon={<BookOpenText size={16} />}
            onClick={() => {
              setScope(value.id);
              onDone();
              useUI.setState({ stack: [] });
              setTab('book');
            }}
          >
            Ledger
          </Button>
          <Button
            variant="solid"
            size="sm"
            icon={<Scales size={16} />}
            onClick={() => {
              onDone();
              push({ name: 'balance-check', accountId: value.id });
            }}
          >
            Check
          </Button>
          <Button variant="solid" size="sm" icon={<Archive size={16} />} onClick={() => void toggleArchive()}>
            {value.archived ? 'Restore' : 'Archive'}
          </Button>
        </div>
      )}
    </div>
  );
}
