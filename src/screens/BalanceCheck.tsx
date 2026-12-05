import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle, MagnifyingGlass, Scales, Trash, Warning } from '@phosphor-icons/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { Button, IconButton } from '../components/ui/Button';
import { Field, SectionTitle, EmptyState } from '../components/ui/Controls';
import { TintIcon } from '../components/ui/Money';
import { EntryRow } from '../components/ledger/EntryRow';
import { useData } from '../state/data';
import { useFmt } from '../state/settings';
import { useUI } from '../state/ui';
import { db } from '../db/db';
import { addCheckpoint, addEntry, deleteCheckpoint, setVerified } from '../db/repo';
import { balanceAt, rowsInRange } from '../lib/ledger';
import { parseMinor } from '../lib/money';
import { format, friendlyDateTime, fromInputDateTime, toInputDateTime } from '../lib/dates';
import { feedback } from '../lib/feedback';
import { toast } from '../state/toast';
import { useConfirm } from '../components/ui/Overlays';

/**
 * Reconciliation: compare the app's balance with a bank statement at a moment in time.
 * Saved checkpoints narrow down exactly where a difference first appeared.
 */
export function BalanceCheckScreen({ initialAccountId }: { initialAccountId?: string }) {
  const { activeAccounts, ledger, categories } = useData();
  const fmt = useFmt();
  const popScreen = useUI((s) => s.popScreen);
  const [accountId, setAccountId] = useState(initialAccountId ?? activeAccounts.find((a) => a.kind === 'bank')?.id ?? activeAccounts[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [when, setWhen] = useState(Date.now());
  const [confirm, dialog] = useConfirm();
  const checkpoints = useLiveQuery(() => db.checkpoints.where('accountId').equals(accountId).toArray(), [accountId]) ?? [];

  const stmt = parseMinor(amount);
  const appAt = balanceAt(ledger, when, accountId);
  const liveDiff = stmt !== null ? stmt - appAt : null;

  const evaluated = useMemo(
    () =>
      [...checkpoints]
        .sort((a, b) => b.date - a.date)
        .map((c) => {
          const app = balanceAt(ledger, c.date, accountId);
          const diff = c.statementBalance - app;
          return { c, app, diff, ok: Math.abs(diff) < 1 };
        }),
    [checkpoints, ledger, accountId],
  );

  // Where did the difference start? Between the newest ✓ before the oldest ⚠ that follows it.
  const range = useMemo(() => {
    const asc = [...evaluated].reverse();
    const firstBad = asc.findIndex((x) => !x.ok);
    if (firstBad < 0) return null;
    const lastGood = firstBad > 0 ? asc[firstBad - 1] : null;
    const bad = asc[firstBad];
    const start = lastGood ? lastGood.c.date + 1 : Number.NEGATIVE_INFINITY;
    const rows = rowsInRange(ledger, start === Number.NEGATIVE_INFINITY ? 0 : start, bad.c.date, accountId).slice().reverse();
    return { lastGood, bad, rows };
  }, [evaluated, ledger, accountId]);

  const save = async () => {
    if (stmt === null) {
      feedback('error');
      toast({ message: 'Enter the balance shown on your statement', tone: 'error' });
      return;
    }
    await addCheckpoint({ accountId, date: when, statementBalance: stmt });
    const ok = Math.abs(stmt - appAt) < 1;
    feedback(ok ? 'success' : 'error');
    toast({ message: ok ? 'Matched — your books agree with the statement' : `Saved — off by ${fmt.money(Math.abs(stmt - appAt))}`, tone: ok ? 'success' : 'error' });
    setAmount('');
  };

  const adjust = async (diff: number, at: number) => {
    const sure = await confirm({
      title: 'Add an adjustment?',
      body: (
        <>
          This adds a <b>{fmt.money(Math.abs(diff))}</b> {diff > 0 ? 'in' : 'out'} adjustment so the books match the statement. Adjustments are kept out of your income and spending reports.
        </>
      ),
      confirmLabel: 'Add adjustment',
    });
    if (!sure) return;
    const other = categories.find((c) => c.type === (diff > 0 ? 'in' : 'out') && c.name === 'Other');
    await addEntry({ type: diff > 0 ? 'in' : 'out', amount: Math.abs(diff), accountId, categoryId: other?.id, note: 'Balance adjustment', date: at, adjustment: true });
    feedback('success');
    toast({ message: 'Adjustment added — balance now matches', tone: 'success' });
  };

  return (
    <div className="pb-16">
      <ScreenHeader title="Balance Check" onBack={popScreen} />
      <div className="px-5">
        <p className="text-[14px] leading-relaxed text-text-2">
          Enter the balance from your bank statement. InOutly compares it with its own balance at that exact moment and helps you find where any difference started.
        </p>

        <div className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5" role="radiogroup" aria-label="Account">
          {activeAccounts.map((a) => (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={a.id === accountId}
              onClick={() => setAccountId(a.id)}
              className={`flex h-11 shrink-0 items-center gap-2 rounded-full pl-1.5 pr-4 text-[13.5px] font-semibold transition-colors ${a.id === accountId ? 'bg-gold-soft text-text shadow-[inset_0_0_0_1.5px_var(--gold)]' : 'bg-surface-2 text-text-2 hairline'}`}
            >
              <TintIcon icon={a.icon} color={a.color} size={30} />
              {a.name}
            </button>
          ))}
        </div>

        <div className="mt-4 space-y-3 rounded-[var(--radius-card)] bg-surface p-4 hairline">
          <Field label="Statement balance" inputMode="decimal" placeholder="e.g. 1034514.25" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-text-2">As of (date & time on the statement)</span>
            <input
              type="datetime-local"
              value={toInputDateTime(when)}
              onChange={(e) => {
                const t = fromInputDateTime(e.target.value);
                if (t) setWhen(t);
              }}
              className="h-12 w-full rounded-2xl bg-surface-2 px-4 text-[16px] outline-none hairline focus:shadow-[inset_0_0_0_1.5px_var(--gold)]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-surface-2 p-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-3">InOutly balance</p>
              <p className="tnum text-[16px] font-semibold text-text">{fmt.money(appAt)}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-3">Difference</p>
              <AnimatePresence mode="wait">
                <motion.p
                  key={liveDiff === null ? 'x' : Math.abs(liveDiff) < 1 ? 'ok' : 'bad'}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`tnum flex items-center gap-1 text-[16px] font-semibold ${liveDiff === null ? 'text-text-3' : Math.abs(liveDiff) < 1 ? 'text-in' : 'text-warn'}`}
                >
                  {liveDiff === null ? '—' : Math.abs(liveDiff) < 1 ? <><CheckCircle size={18} weight="fill" aria-hidden /> Matched</> : fmt.money(liveDiff, 'always')}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
          <Button variant="gold" size="lg" block onClick={() => void save()} icon={<Scales size={20} weight="duotone" />}>
            Save check
          </Button>
        </div>

        {range && (
          <>
            <SectionTitle>Where the difference started</SectionTitle>
            <div className="rounded-[var(--radius-card)] bg-warn-soft p-4 hairline">
              <p className="flex items-start gap-2 text-[14px] leading-relaxed text-text">
                <MagnifyingGlass size={20} weight="duotone" className="mt-0.5 shrink-0 text-warn" aria-hidden />
                <span>
                  Your books were {range.lastGood ? <>correct on <b>{friendlyDateTime(range.lastGood.c.date)}</b></> : <>never checked before</>} and off by{' '}
                  <b className="tnum">{fmt.money(Math.abs(range.bad.diff))}</b> on <b>{friendlyDateTime(range.bad.c.date)}</b>. Check the {range.rows.length} entries in between and tick the ones that match the statement.
                </span>
              </p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => void adjust(range.bad.diff, range.bad.c.date)}>
                Can't find it? Add adjustment of {fmt.money(Math.abs(range.bad.diff))}
              </Button>
            </div>
            <div className="mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
              {range.rows.map((r) => (
                <div key={r.entry.id} className="flex items-center">
                  <label className="grid h-full shrink-0 place-items-center pl-4">
                    <input
                      type="checkbox"
                      checked={!!r.entry.verified}
                      onChange={(e) => {
                        void setVerified(r.entry.id, e.target.checked);
                        feedback('toggle');
                      }}
                      aria-label={`Verified: ${r.entry.note || 'entry'}`}
                      className="size-5 accent-[var(--gold)]"
                    />
                  </label>
                  <div className="min-w-0 flex-1">
                    <EntryRow row={r} scope={accountId} showDate={format(r.entry.date, 'd MMM')} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <SectionTitle>Saved checks</SectionTitle>
        {evaluated.length === 0 ? (
          <div className="rounded-[var(--radius-card)] bg-surface hairline">
            <EmptyState icon={<Scales size={30} weight="duotone" />} title="No checks yet" body="Save a check whenever you look at your statement. Checks show up in the Book too." />
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-card)] bg-surface hairline">
            {evaluated.map(({ c, app, diff, ok }) => (
              <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                <span className={`grid size-10 shrink-0 place-items-center rounded-2xl ${ok ? 'bg-in-soft text-in' : 'bg-warn-soft text-warn'}`}>
                  {ok ? <CheckCircle size={22} weight="fill" aria-hidden /> : <Warning size={22} weight="fill" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-medium text-text">{friendlyDateTime(c.date)}</span>
                  <span className="tnum block text-[12.5px] text-text-3">
                    Statement {fmt.num(c.statementBalance)} · App {fmt.num(app)}
                  </span>
                </span>
                <span className={`tnum text-[14px] font-semibold ${ok ? 'text-in' : 'text-warn'}`}>{ok ? 'Matched' : fmt.money(diff, 'always')}</span>
                <IconButton
                  label="Delete check"
                  className="size-9"
                  onClick={async () => {
                    await deleteCheckpoint(c.id);
                    feedback('delete');
                  }}
                >
                  <Trash size={16} />
                </IconButton>
              </div>
            ))}
          </div>
        )}
      </div>
      {dialog}
    </div>
  );
}
