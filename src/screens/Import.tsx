import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, CheckCircle, FileArrowUp, Info, Sparkle } from '@phosphor-icons/react';
import { useMemo, useRef, useState } from 'react';
import { ScreenHeader } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { SectionTitle } from '../components/ui/Controls';
import { TintIcon } from '../components/ui/Money';
import { useUI } from '../state/ui';
import { useData } from '../state/data';
import { useFmt } from '../state/settings';
import { toast } from '../state/toast';
import { applyImport, planFromFile, type ImportResult } from '../import/applyImport';
import { willImport, type ImportPlan } from '../import/moneyManager';
import { feedback } from '../lib/feedback';
import { format } from '../lib/dates';

/** Money Manager import wizard: pick file → review → import → done. */
export function ImportScreen() {
  const popScreen = useUI((s) => s.popScreen);
  const showDay = useUI((s) => s.showDay);
  const { accountById, ledger } = useData();
  const fmt = useFmt();
  const input = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [overrides, setOverrides] = useState(new Map<number, boolean>());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const pick = async (f: File) => {
    setBusy(true);
    try {
      setPlan(await planFromFile(f));
      setOverrides(new Map());
      setResult(null);
    } catch (e) {
      feedback('error');
      toast({ message: (e as Error).message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const counts = useMemo(() => {
    if (!plan) return null;
    const by = (role: string) => plan.rows.filter((r) => r.role === role);
    return {
      importing: plan.rows.filter((r) => willImport(r, overrides)).length,
      opening: by('opening'),
      carry: by('carry'),
      duplicates: by('duplicate').length,
      other: by('unknown').length + by('transfer-pair').length,
    };
  }, [plan, overrides]);

  const doImport = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      const r = await applyImport(plan, overrides);
      setResult(r);
      feedback('success');
    } catch (e) {
      feedback('error');
      toast({ message: `Import failed — nothing was saved. ${(e as Error).message}`, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pb-16">
      <ScreenHeader title="Import from Money Manager" onBack={popScreen} />
      <div className="px-5">
        <AnimatePresence mode="wait">
          {result ? (
            <motion.div key="done" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="rounded-[var(--radius-card)] bg-surface p-6 text-center hairline">
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1, transition: { type: 'spring', damping: 12, stiffness: 300 } }} className="mx-auto grid size-16 place-items-center rounded-full bg-in-soft text-in">
                <CheckCircle size={38} weight="fill" aria-hidden />
              </motion.div>
              <p className="mt-4 font-serif text-[22px] font-semibold text-text">Import complete</p>
              <p className="mt-1 text-[14px] text-text-2">
                {result.imported} entries imported · {result.skipped} skipped
                {result.newCategories ? ` · ${result.newCategories} new ${result.newCategories === 1 ? 'category' : 'categories'}` : ''}
              </p>
              <div className="mt-5 rounded-2xl bg-gold-soft px-4 py-3">
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-text-3">Your balance now</p>
                <p className="tnum text-[26px] font-semibold text-text">{fmt.money(ledger.totalNow)}</p>
                <p className="mt-1 text-[12.5px] text-text-3">Compare this with your real balance. If it differs, use Balance Check to find where.</p>
              </div>
              <Button variant="gold" size="lg" block className="mt-5" icon={<ArrowRight size={18} weight="bold" />} onClick={() => showDay(format(Date.now(), 'yyyy-MM-dd'), null)}>
                Open the Book
              </Button>
            </motion.div>
          ) : !plan ? (
            <motion.div key="pick" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <ol className="space-y-3 rounded-[var(--radius-card)] bg-surface p-5 text-[14.5px] leading-relaxed text-text-2 hairline">
                {['In Money Manager open More → Backup → Export data to Excel.', 'Save the file to your phone (or send it to yourself).', 'Tap the button below and choose that file. You will see a preview before anything is saved.'].map((t, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gold-soft text-[13px] font-bold text-gold">{i + 1}</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ol>
              <Button variant="gold" size="lg" block className="mt-4" disabled={busy} onClick={() => input.current?.click()} icon={<FileArrowUp size={20} weight="bold" />}>
                {busy ? 'Reading file…' : 'Choose export file'}
              </Button>
            </motion.div>
          ) : (
            <motion.div key="review" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="rounded-[var(--radius-card)] bg-surface p-4 hairline">
                <p className="font-serif text-[19px] font-semibold text-text">Review before importing</p>
                <p className="mt-1 text-[13px] text-text-3">
                  {format(plan.from, 'd MMM yyyy')} – {format(plan.to, 'd MMM yyyy')} · {plan.rows.length} rows in file
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Mini label="Will import" value={String(counts!.importing)} />
                  <Mini label="Money in" value={fmt.compact(plan.totalIn)} tone="in" />
                  <Mini label="Money out" value={fmt.compact(plan.totalOut)} tone="out" />
                </div>
                {counts!.duplicates > 0 && <p className="mt-3 text-[13px] text-text-3">{counts!.duplicates} entries were already imported and will be skipped.</p>}
              </div>

              {counts!.opening.length > 0 && (
                <>
                  <SectionTitle>Opening balance</SectionTitle>
                  <div className="rounded-[var(--radius-card)] bg-surface p-4 hairline">
                    {plan.accounts
                      .filter((a) => a.opening)
                      .map((a) => (
                        <p key={a.name} className="flex items-center justify-between text-[14.5px] text-text">
                          <span>{a.targetId ? accountById.get(a.targetId)?.name : a.name}</span>
                          <span className="tnum font-semibold">{fmt.money(a.opening)}</span>
                        </p>
                      ))}
                    <p className="mt-2 text-[12.5px] leading-relaxed text-text-3">Your "Opening Balance" entry becomes the account's starting balance instead of income.</p>
                  </div>
                </>
              )}

              {counts!.carry.length > 0 && (
                <>
                  <SectionTitle>Carry-forward entries</SectionTitle>
                  <div className="rounded-[var(--radius-card)] bg-warn-soft p-4 hairline">
                    <p className="flex gap-2 text-[13.5px] leading-relaxed text-text">
                      <Sparkle size={18} weight="fill" className="mt-0.5 shrink-0 text-gold" aria-hidden />
                      InOutly carries your balance forward automatically, so these manual entries are skipped — importing them would count the same money twice. Tick any that were real income.
                    </p>
                    <div className="mt-3 space-y-2">
                      {counts!.carry.map((r) => (
                        <label key={r.index} className="flex items-center gap-3 rounded-2xl bg-surface px-3 py-2.5">
                          <input
                            type="checkbox"
                            className="size-5 accent-[var(--gold)]"
                            checked={overrides.get(r.index) ?? false}
                            onChange={(e) => setOverrides(new Map(overrides).set(r.index, e.target.checked))}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] font-medium text-text">{r.note}</span>
                            <span className="block text-[12px] text-text-3">
                              {format(r.date, 'd MMM yyyy')} · {r.reason}
                            </span>
                          </span>
                          <span className="tnum text-[14px] font-semibold text-text">{fmt.num(r.amount)}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <SectionTitle>Accounts & categories</SectionTitle>
              <div className="rounded-[var(--radius-card)] bg-surface p-4 hairline">
                {plan.accounts.map((a) => (
                  <p key={a.name} className="flex items-center justify-between py-1 text-[14px] text-text">
                    <span>"{a.name}"</span>
                    <span className="text-text-2">
                      → {a.targetId ? accountById.get(a.targetId)?.name : <span className="text-gold">new account</span>}
                    </span>
                  </p>
                ))}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {plan.categories.map((c) => (
                    <span key={c.key} className="flex items-center gap-1.5 rounded-full bg-surface-2 py-1 pl-1 pr-2.5 text-[12.5px] text-text-2">
                      <TintIcon icon={c.icon} color={c.type === 'in' ? '#4CC38A' : '#F08A6B'} size={22} />
                      {c.name}
                      {!c.targetId && <span className="font-semibold text-gold">new</span>}
                    </span>
                  ))}
                </div>
                {plan.hasTransfers && (
                  <p className="mt-3 flex gap-2 text-[12.5px] text-text-3">
                    <Info size={16} className="shrink-0" aria-hidden /> Transfers were found — please review them in the Book after importing.
                  </p>
                )}
              </div>

              <div className="mt-5 flex gap-2">
                <Button variant="solid" onClick={() => setPlan(null)}>
                  Cancel
                </Button>
                <Button variant="gold" size="lg" block disabled={busy || counts!.importing === 0} onClick={() => void doImport()}>
                  {busy ? 'Importing…' : `Import ${counts!.importing} entries`}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <input
          ref={input}
          type="file"
          accept=".xls,.xlsx,.html,.htm,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/html"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void pick(f);
          }}
        />
      </div>
    </div>
  );
}

function Mini({ label, value, tone }: { label: string; value: string; tone?: 'in' | 'out' }) {
  return (
    <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-text-3">{label}</p>
      <p className={`tnum text-[16px] font-semibold ${tone === 'in' ? 'text-in' : tone === 'out' ? 'text-out' : 'text-text'}`}>{value}</p>
    </div>
  );
}
