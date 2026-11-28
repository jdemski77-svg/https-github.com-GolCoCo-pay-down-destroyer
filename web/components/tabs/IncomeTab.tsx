'use client';

import { useEffect, useMemo, useState } from 'react';
import { loadPlan } from '@/lib/planStore';
import { useAutosave } from '@/components/useAutosave';
import SaveBar from '@/components/SaveBar';
import { IncomeCategory, IncomeEntry } from '@/lib/types';
import {
  CTRL_INCOME_CHECK,
  CTRL_INCOME_GOVER,
  CTRL_INCOME_PAYCHECK,
  CTRL_INCOME_RETIRE,
  HINT_INCOME,
  HINT_INCOME_CHECK,
  HINT_INCOME_GOVER,
  HINT_INCOME_PAYCHECK,
  HINT_INCOME_RETIRE,
  INCOME_SLOTS,
} from '@/lib/constants';

const SECTIONS: { category: IncomeCategory; title: string; hint: string }[] = [
  { category: 'paycheck', title: CTRL_INCOME_PAYCHECK, hint: HINT_INCOME_PAYCHECK },
  { category: 'retirement', title: CTRL_INCOME_RETIRE, hint: HINT_INCOME_RETIRE },
  { category: 'governmental', title: CTRL_INCOME_GOVER, hint: HINT_INCOME_GOVER },
  { category: 'checking', title: CTRL_INCOME_CHECK, hint: HINT_INCOME_CHECK },
];

const CATEGORIES: IncomeCategory[] = ['paycheck', 'retirement', 'governmental', 'checking'];
/** Sections that add up to Income Total. Checking and Savings is for organizing only. */
const TOTALED_CATEGORIES: IncomeCategory[] = ['paycheck', 'retirement', 'governmental'];

function emptyEntries(category: IncomeCategory): IncomeEntry[] {
  return Array.from({ length: INCOME_SLOTS }, (_, i) => ({ category, slot: i + 1, source: '', amount: 0 }));
}

export default function IncomeTab() {
  const [entries, setEntries] = useState<Record<IncomeCategory, IncomeEntry[]>>({
    paycheck: emptyEntries('paycheck'),
    retirement: emptyEntries('retirement'),
    governmental: emptyEntries('governmental'),
    checking: emptyEntries('checking'),
  });
  const [incomeTotal, setIncomeTotal] = useState(0);
  // When true, Income Total follows the four sections (as in the desktop app).
  // Typing into Income Total turns it off so the typed value stays until the next
  // amount edit, which turns it back on.
  const [autoTotals, setAutoTotals] = useState(false);
  const [loading, setLoading] = useState(true);

  const subtotals = useMemo(() => {
    const result: Record<IncomeCategory, number> = { paycheck: 0, retirement: 0, governmental: 0, checking: 0 };
    CATEGORIES.forEach((cat) => {
      result[cat] = entries[cat].reduce((s, e) => s + (Number(e.amount) || 0), 0);
    });
    return result;
  }, [entries]);

  // Income Total = paychecks + retirement/investment + government benefits.
  // Checking and Savings is only there to help members organize their finances,
  // so it is never added to Income Total (or any other total).
  const computedTotal = useMemo(
    () => Math.round(TOTALED_CATEGORIES.reduce((s, cat) => s + subtotals[cat], 0) * 100) / 100,
    [subtotals]
  );

  const { markDirty, saveNow, dirty, saving, error, justSaved } = useAutosave(
    'income',
    () => ({
      income_entries: CATEGORIES.flatMap((cat) =>
        entries[cat].map((e) => ({ category: cat, slot: e.slot, source: e.source, amount: e.amount }))
      ),
      income_total: autoTotals ? computedTotal : incomeTotal,
    }),
    'Failed to save income. Please try again.'
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const plan = await loadPlan().catch(() => null);
      if (!active) return;
      const incomeRows = plan?.income_entries ?? [];
      const settings = plan;
      setEntries((prev) => {
        const next = { ...prev };
        CATEGORIES.forEach((cat) => {
          const base = emptyEntries(cat);
          (incomeRows || [])
            .filter((r) => r.category === cat)
            .forEach((r) => {
              base[r.slot - 1] = { ...base[r.slot - 1], source: r.source, amount: Number(r.amount) };
            });
          next[cat] = base;
        });
        return next;
      });
      if (settings?.income_total != null) setIncomeTotal(Number(settings.income_total) || 0);
      // A saved plan keeps its saved total until the next amount edit.
      setAutoTotals(!plan);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Keep Income Total (shown and saved) in step with the sections while autoTotals is on.
  useEffect(() => {
    if (autoTotals && !loading) setIncomeTotal(computedTotal);
  }, [autoTotals, loading, computedTotal]);

  function updateEntry(category: IncomeCategory, slot: number, field: 'source' | 'amount', value: string) {
    setEntries((prev) => {
      const list = prev[category].slice();
      const idx = slot - 1;
      list[idx] = { ...list[idx], [field]: field === 'amount' ? Number(value) || 0 : value };
      return { ...prev, [category]: list };
    });
    // Only amounts that feed Income Total switch automatic totals back on.
    if (field === 'amount' && TOTALED_CATEGORIES.includes(category)) setAutoTotals(true);
    markDirty();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-20">
      <div className="panel p-3 text-sm text-gray-700">
        <span className="font-bold">Dan: </span>
        {HINT_INCOME}
      </div>

      {SECTIONS.map(({ category, title, hint }) => (
        <div key={category} className="panel">
          <div className="section-header">{title}</div>
          <p className="border-b border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">{hint}</p>
          <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
            {entries[category].map((entry) => (
              <div key={entry.slot} className="flex gap-2">
                <input
                  className="field-input"
                  placeholder={`Source ${entry.slot}`}
                  value={entry.source}
                  onChange={(e) => updateEntry(category, entry.slot, 'source', e.target.value)}
                />
                <input
                  className="field-input w-28"
                  type="number"
                  step="0.01"
                  placeholder="Amount"
                  value={entry.amount || ''}
                  onChange={(e) => updateEntry(category, entry.slot, 'amount', e.target.value)}
                />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-gray-200 px-3 py-2 text-sm">
            <span className="text-xs text-gray-500">
              {category === 'checking' ? 'For your records only — not added to Income Total.' : ''}
            </span>
            <span className="font-semibold">
              Subtotal: ${subtotals[category].toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      ))}

      <div className="panel flex items-center justify-end gap-3 p-4">
        <label className="field-label m-0">Income Total</label>
        <input
          className="field-input w-40 text-right font-bold"
          type="number"
          step="0.01"
          value={incomeTotal}
          onChange={(e) => {
            setIncomeTotal(Number(e.target.value) || 0);
            setAutoTotals(false);
            markDirty();
          }}
        />
      </div>

      <SaveBar dirty={dirty} saving={saving} error={error} justSaved={justSaved} onSave={saveNow} />
    </div>
  );
}
