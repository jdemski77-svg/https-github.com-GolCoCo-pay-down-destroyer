'use client';

import { useEffect, useMemo, useState } from 'react';
import { loadPlan } from '@/lib/planStore';
import { useAutosave } from '@/components/useAutosave';
import SaveBar from '@/components/SaveBar';
import { CreditEntry, CreditType, LoanEntry, MonthlyBillEntry, UserSettings } from '@/lib/types';
import {
  CTRL_DEBTS_CREDITCARDS,
  CTRL_DEBTS_LIVING_EXP,
  CTRL_DEBTS_LOANS,
  CTRL_DEBTS_MONTHLY_BILLING,
  DEBTS_CREDITS_SLOTS,
  DEBTS_LIVING_SLOTS,
  DEBTS_LOANS_SLOTS,
  DEBTS_MONTHLY_SLOTS,
  HINT_DEBTS,
  HINT_DEBTS_LIVING,
  HINT_DEBTS_LOANS,
  HINT_DEBTS_MONTHLY,
} from '@/lib/constants';

function emptyBills(n: number): MonthlyBillEntry[] {
  return Array.from({ length: n }, (_, i) => ({ slot: i + 1, chargeable: false, source: '', amount: 0 }));
}
function emptyLoans(n: number): LoanEntry[] {
  return Array.from({ length: n }, (_, i) => ({
    slot: i + 1,
    source: '',
    payment: 0,
    balance: 0,
    interest_rate: 0,
    outstanding_interest: 0,
  }));
}
function emptyCredits(n: number): CreditEntry[] {
  return Array.from({ length: n }, (_, i) => ({
    slot: i + 1,
    source: '',
    payment: 0,
    balance: 0,
    interest_rate: 0,
    credit_limit: 0,
    type: 'CC' as CreditType,
  }));
}

const defaultSettings: UserSettings = {
  user_id: '',
  income_total: 0,
  mortgage_rent_payment: 0,
  total_monthly_exp: 0,
  total_debts: 0,
  chargeable_expenses: 0,
  non_chargeable_expenses: 0,
  credit_score_1: '',
  credit_score_2: '',
};

/** Copies the settings fields off a saved plan, filling any gaps with defaults. */
function pickSettings(plan: Partial<UserSettings>): Partial<UserSettings> {
  const out: Partial<UserSettings> = {};
  (Object.keys(defaultSettings) as (keyof UserSettings)[]).forEach((k) => {
    if (k !== 'user_id' && plan[k] != null) (out as Record<string, unknown>)[k] = plan[k];
  });
  return out;
}

export default function DebtsTab() {
  const [bills, setBills] = useState<MonthlyBillEntry[]>(emptyBills(DEBTS_MONTHLY_SLOTS));
  const [living, setLiving] = useState<MonthlyBillEntry[]>(emptyBills(DEBTS_LIVING_SLOTS));
  const [loans, setLoans] = useState<LoanEntry[]>(emptyLoans(DEBTS_LOANS_SLOTS));
  const [credits, setCredits] = useState<CreditEntry[]>(emptyCredits(DEBTS_CREDITS_SLOTS));
  const [settings, setSettings] = useState<UserSettings>({ ...defaultSettings });
  // When true, the five totals below follow the tables (as in the desktop app).
  // Typing into a total box turns it off so the typed value stays until the next
  // table edit; editing an amount, payment, balance, YES/NO or Mortgage/Rent turns it back on.
  const [autoTotals, setAutoTotals] = useState(false);
  const [loading, setLoading] = useState(true);

  const totals = useMemo(() => {
    const n = (x: unknown) => Number(x) || 0;
    const cents = (x: number) => Math.round(x * 100) / 100;
    const sum = <T,>(rows: T[], pick: (r: T) => unknown) => rows.reduce((s, r) => s + n(pick(r)), 0);

    const billsYes = sum(bills.filter((b) => b.chargeable), (b) => b.amount);
    const billsNo = sum(bills.filter((b) => !b.chargeable), (b) => b.amount);
    const livingYes = sum(living.filter((b) => b.chargeable), (b) => b.amount);
    const livingNo = sum(living.filter((b) => !b.chargeable), (b) => b.amount);
    const loanPayments = sum(loans, (l) => l.payment);
    const creditPayments = sum(credits, (c) => c.payment);
    const mortgage = n(settings.mortgage_rent_payment);

    return {
      total_monthly_exp: cents(loanPayments + creditPayments + mortgage + billsYes + billsNo + livingYes + livingNo),
      total_debts: cents(sum(loans, (l) => l.balance) + sum(credits, (c) => c.balance)),
      chargeable_expenses: cents(billsYes + livingYes),
      non_chargeable_expenses: cents(billsNo + livingNo + loanPayments + creditPayments + mortgage),
    };
  }, [bills, living, loans, credits, settings.mortgage_rent_payment]);

  const { markDirty, saveNow, dirty, saving, error, justSaved } = useAutosave(
    'debts',
    () => {
      // income_total belongs to the Income tab, so it is not written here.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { user_id: _u, income_total: _i, ...debtSettings } = settings;
      return {
        monthly_bills: bills,
        living_expenses: living,
        loans,
        credits,
        ...debtSettings,
        ...(autoTotals ? totals : {}),
      };
    },
    'Failed to save debts. Please try again.'
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const plan = await loadPlan().catch(() => null);
      if (!active) return;
      const billsRes = { data: plan?.monthly_bills ?? [] };
      const livingRes = { data: plan?.living_expenses ?? [] };
      const loansRes = { data: plan?.loans ?? [] };
      const creditsRes = { data: plan?.credits ?? [] };

      const base = emptyBills(DEBTS_MONTHLY_SLOTS);
      (billsRes.data || []).forEach((r) => (base[r.slot - 1] = { slot: r.slot, chargeable: r.chargeable, source: r.source, amount: Number(r.amount) }));
      setBills(base);

      const baseLiving = emptyBills(DEBTS_LIVING_SLOTS);
      (livingRes.data || []).forEach((r) => (baseLiving[r.slot - 1] = { slot: r.slot, chargeable: r.chargeable, source: r.source, amount: Number(r.amount) }));
      setLiving(baseLiving);

      const baseLoans = emptyLoans(DEBTS_LOANS_SLOTS);
      (loansRes.data || []).forEach(
        (r) =>
          (baseLoans[r.slot - 1] = {
            slot: r.slot,
            source: r.source,
            payment: Number(r.payment),
            balance: Number(r.balance),
            interest_rate: Number(r.interest_rate),
            outstanding_interest: Number(r.outstanding_interest),
          })
      );
      setLoans(baseLoans);

      const baseCredits = emptyCredits(DEBTS_CREDITS_SLOTS);
      (creditsRes.data || []).forEach(
        (r) =>
          (baseCredits[r.slot - 1] = {
            slot: r.slot,
            source: r.source,
            payment: Number(r.payment),
            balance: Number(r.balance),
            interest_rate: Number(r.interest_rate),
            credit_limit: Number(r.credit_limit),
            type: r.type,
          })
      );
      setCredits(baseCredits);

      if (plan) setSettings((s) => ({ ...s, ...pickSettings(plan) }));
      // A saved plan keeps its saved totals until the next table edit.
      setAutoTotals(!plan);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Keep the totals shown (and saved) in step with the tables while autoTotals is on.
  useEffect(() => {
    if (!autoTotals || loading) return;
    setSettings((s) =>
      s.total_monthly_exp === totals.total_monthly_exp &&
      s.total_debts === totals.total_debts &&
      s.chargeable_expenses === totals.chargeable_expenses &&
      s.non_chargeable_expenses === totals.non_chargeable_expenses
        ? s
        : { ...s, ...totals }
    );
  }, [autoTotals, loading, totals]);

  /** True when a row edit changes a number that feeds the totals. */
  function affectsTotals(patch: object): boolean {
    return ['amount', 'payment', 'balance', 'chargeable'].some((k) => k in patch);
  }

  function updateSettings(patch: Partial<UserSettings>) {
    setSettings((s) => ({ ...s, ...patch }));
    markDirty();
  }

  /** The member typed into a total box: keep their value until the next table edit. */
  function updateTotal(patch: Partial<UserSettings>) {
    setAutoTotals(false);
    updateSettings(patch);
  }

  function updateBillLike(
    setter: React.Dispatch<React.SetStateAction<MonthlyBillEntry[]>>,
    slot: number,
    patch: Partial<MonthlyBillEntry>
  ) {
    setter((prev) => {
      const list = prev.slice();
      list[slot - 1] = { ...list[slot - 1], ...patch };
      return list;
    });
    if (affectsTotals(patch)) setAutoTotals(true);
    markDirty();
  }

  function updateLoan(slot: number, patch: Partial<LoanEntry>) {
    setLoans((prev) => {
      const list = prev.slice();
      list[slot - 1] = { ...list[slot - 1], ...patch };
      return list;
    });
    if (affectsTotals(patch)) setAutoTotals(true);
    markDirty();
  }

  function updateCredit(slot: number, patch: Partial<CreditEntry>) {
    setCredits((prev) => {
      const list = prev.slice();
      list[slot - 1] = { ...list[slot - 1], ...patch };
      return list;
    });
    if (affectsTotals(patch)) setAutoTotals(true);
    markDirty();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-20">
      <div className="panel p-3 text-sm text-gray-700">{HINT_DEBTS}</div>

      <BillSection
        title={CTRL_DEBTS_MONTHLY_BILLING}
        hint={HINT_DEBTS_MONTHLY}
        entries={bills}
        onChange={(slot, patch) => updateBillLike(setBills, slot, patch)}
      />
      <BillSection
        title={CTRL_DEBTS_LIVING_EXP}
        hint={HINT_DEBTS_LIVING}
        entries={living}
        onChange={(slot, patch) => updateBillLike(setLiving, slot, patch)}
      />

      <div className="panel">
        <div className="section-header">{CTRL_DEBTS_LOANS}</div>
        <p className="border-b border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">{HINT_DEBTS_LOANS}</p>
        <div className="overflow-x-auto p-3">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500">
                <th className="p-1">Source</th>
                <th className="p-1">Payment</th>
                <th className="p-1">Balance</th>
                <th className="p-1">Rate %</th>
                <th className="p-1"># of Payments Remaining</th>
              </tr>
            </thead>
            <tbody>
              {loans.map((l) => (
                <tr key={l.slot}>
                  <td className="p-1">
                    <input className="field-input" value={l.source} onChange={(e) => updateLoan(l.slot, { source: e.target.value })} />
                  </td>
                  <td className="p-1">
                    <input className="field-input w-28" type="number" step="0.01" value={l.payment || ''} onChange={(e) => updateLoan(l.slot, { payment: Number(e.target.value) || 0 })} />
                  </td>
                  <td className="p-1">
                    <input className="field-input w-28" type="number" step="0.01" value={l.balance || ''} onChange={(e) => updateLoan(l.slot, { balance: Number(e.target.value) || 0 })} />
                  </td>
                  <td className="p-1">
                    <input className="field-input w-20" type="number" step="0.01" value={l.interest_rate || ''} onChange={(e) => updateLoan(l.slot, { interest_rate: Number(e.target.value) || 0 })} />
                  </td>
                  <td className="p-1">
                    <input className="field-input w-28" type="number" min="0" max="999" step="1" inputMode="numeric" value={l.outstanding_interest || ''} onChange={(e) => updateLoan(l.slot, { outstanding_interest: Math.min(999, Math.max(0, Math.round(Number(e.target.value.slice(0, 3)) || 0))) })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div className="section-header">{CTRL_DEBTS_CREDITCARDS}</div>
        <div className="overflow-x-auto p-3">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500">
                <th className="p-1">Source</th>
                <th className="p-1">Payment</th>
                <th className="p-1">Balance</th>
                <th className="p-1">Rate %</th>
                <th className="p-1">Limit</th>
                <th className="p-1">Type</th>
              </tr>
            </thead>
            <tbody>
              {credits.map((c) => (
                <tr key={c.slot}>
                  <td className="p-1">
                    <input className="field-input" value={c.source} onChange={(e) => updateCredit(c.slot, { source: e.target.value })} />
                  </td>
                  <td className="p-1">
                    <input className="field-input w-28" type="number" step="0.01" value={c.payment || ''} onChange={(e) => updateCredit(c.slot, { payment: Number(e.target.value) || 0 })} />
                  </td>
                  <td className="p-1">
                    <input className="field-input w-28" type="number" step="0.01" value={c.balance || ''} onChange={(e) => updateCredit(c.slot, { balance: Number(e.target.value) || 0 })} />
                  </td>
                  <td className="p-1">
                    <input className="field-input w-20" type="number" step="0.01" value={c.interest_rate || ''} onChange={(e) => updateCredit(c.slot, { interest_rate: Number(e.target.value) || 0 })} />
                  </td>
                  <td className="p-1">
                    <input className="field-input w-28" type="number" step="0.01" value={c.credit_limit || ''} onChange={(e) => updateCredit(c.slot, { credit_limit: Number(e.target.value) || 0 })} />
                  </td>
                  <td className="p-1">
                    <select
                      className="field-input"
                      value={c.type}
                      onChange={(e) => updateCredit(c.slot, { type: e.target.value as CreditType })}
                    >
                      <option value="CC">CC</option>
                      <option value="LOC">LOC</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
        <Field
          label="Mortgage/Rent Payment"
          value={settings.mortgage_rent_payment}
          onChange={(v) => {
            setAutoTotals(true);
            updateSettings({ mortgage_rent_payment: v });
          }}
        />
        <Field label="Total Monthly Expense" value={settings.total_monthly_exp} onChange={(v) => updateTotal({ total_monthly_exp: v })} />
        <Field label="Total Debt" value={settings.total_debts} onChange={(v) => updateTotal({ total_debts: v })} />
        <Field label="Chargeable Expenses" value={settings.chargeable_expenses} onChange={(v) => updateTotal({ chargeable_expenses: v })} />
        <Field label="Non-Chargeable Expenses" value={settings.non_chargeable_expenses} onChange={(v) => updateTotal({ non_chargeable_expenses: v })} />
        <div>
          <label className="field-label">Credit Score 1</label>
          <input className="field-input" value={settings.credit_score_1} onChange={(e) => updateSettings({ credit_score_1: e.target.value })} />
        </div>
        <div>
          <label className="field-label">Credit Score 2</label>
          <input className="field-input" value={settings.credit_score_2} onChange={(e) => updateSettings({ credit_score_2: e.target.value })} />
        </div>
      </div>

      <SaveBar dirty={dirty} saving={saving} error={error} justSaved={justSaved} onSave={saveNow} />
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label className="field-label">{label}</label>
      <input className="field-input" type="number" step="0.01" value={value || ''} onChange={(e) => onChange(Number(e.target.value) || 0)} />
    </div>
  );
}

function BillSection({
  title,
  hint,
  entries,
  onChange,
}: {
  title: string;
  hint: string;
  entries: MonthlyBillEntry[];
  onChange: (slot: number, patch: Partial<MonthlyBillEntry>) => void;
}) {
  return (
    <div className="panel">
      <div className="section-header">{title}</div>
      <p className="border-b border-gray-200 bg-gray-50 p-3 text-xs text-gray-600 whitespace-pre-line">{hint}</p>
      <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
        {entries.map((entry) => (
          <div key={entry.slot} className="flex items-center gap-2">
            <select
              className="field-input w-20"
              value={entry.chargeable ? 'YES' : 'NO'}
              onChange={(e) => onChange(entry.slot, { chargeable: e.target.value === 'YES' })}
            >
              <option value="NO">NO</option>
              <option value="YES">YES</option>
            </select>
            <input
              className="field-input"
              placeholder={`Source ${entry.slot}`}
              value={entry.source}
              onChange={(e) => onChange(entry.slot, { source: e.target.value })}
            />
            <input
              className="field-input w-24"
              type="number"
              step="0.01"
              placeholder="Amount"
              value={entry.amount || ''}
              onChange={(e) => onChange(entry.slot, { amount: Number(e.target.value) || 0 })}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
