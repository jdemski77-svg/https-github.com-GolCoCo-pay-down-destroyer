import { PayDownResult, PayDownResultRow, TraditionalResult } from './types';

/**
 * The "Traditional" comparison: paying only the card's regular monthly payment.
 * Port of CtrlPDImplement.xaml.cs: UpdateSavingsResultTable.
 * `rate` is the MONTHLY rate as a decimal (annual % / 100 / 12). The desktop app
 * passed the annual rate here, which charged a full year's interest every month.
 */
export function calcTraditional(balance: number, payment: number, rate: number): TraditionalResult {
  let totalinterest = 0;
  let interest = balance * rate;
  let principal = payment - interest;
  if (principal <= 0) {
    return { monthsToPayCurrent: -1, totalInterestPaidCurrent: -1 };
  }
  totalinterest += interest;
  balance -= principal;
  if (payment >= balance) {
    return { monthsToPayCurrent: 1, totalInterestPaidCurrent: interest };
  }
  let months = 0;
  while (payment < balance && months < 1200) {
    interest = balance * rate;
    principal = payment - interest;
    if (principal <= 0) {
      return { monthsToPayCurrent: -1, totalInterestPaidCurrent: -1 };
    }
    balance -= principal;
    totalinterest += interest;
    months += 1;
  }
  if (months >= 1200) {
    return { monthsToPayCurrent: -1, totalInterestPaidCurrent: -1 };
  }
  interest = balance * rate;
  totalinterest += interest;
  return {
    monthsToPayCurrent: months + 2,
    totalInterestPaidCurrent: Math.round(totalinterest * 100) / 100,
  };
}

/**
 * The "Pay Down" strategy. sb = initial balance, ai = available income,
 * ir = annual interest rate as decimal (e.g. 0.18 for 18%), ce = chargeable expenses.
 *
 * Phase 1 (from the spreadsheet macro / desktop app): while the balance is at least the
 * available income, each month the available income is paid in, chargeable expenses
 * and interest go back on:  ending = (balance - ai) + ce + interest.
 *
 * Phase 2 (added): once the balance is below the available income, each month the
 * differential (ai - ce) comes off the balance, until the balance is below the
 * differential. No interest is added: the available income covers the whole balance.
 *
 * Final month: the leftover (now below the differential) is paid off and counted
 * as one more month, ending at $0.
 */
export function calcPayDown(sb: number, ai: number, ir: number, ce: number): PayDownResult {
  const MAX_MONTHS = 1200;
  const rows: PayDownResultRow[] = [];
  let balance = sb;

  const result = (outcome: PayDownResult['outcome']): PayDownResult => ({
    rows,
    totalInterestPaid: rows.reduce((sum, r) => sum + r.interest, 0),
    monthsToPay: rows.length,
    outcome,
  });

  // Phase 1
  while (balance >= ai && rows.length < MAX_MONTHS) {
    const sb1 = balance - ai;
    const interest = Math.floor(((balance - ai + balance) / 2) * (ir / 12)) + 1;
    const ending = sb1 + ce + interest;
    if (balance < ending) return result('increasing');
    rows.push({
      monthsToPayoff: rows.length + 1,
      monthlyStartingBalance: balance,
      availableIncome: ai,
      newBalance: sb1,
      chargeableExp: ce,
      interest,
      monthlyEndingBalance: ending,
    });
    balance = ending;
  }

  // Phase 2
  const differential = ai - ce;
  if (differential <= 0) return result(balance > 0 ? 'increasing' : rows.length ? 'ok' : 'immediate');
  while (balance >= differential && rows.length < MAX_MONTHS) {
    const ending = balance - differential;
    rows.push({
      monthsToPayoff: rows.length + 1,
      monthlyStartingBalance: balance,
      availableIncome: ai,
      newBalance: 0, // the available income pays off the whole balance this month
      chargeableExp: ce,
      interest: 0,
      monthlyEndingBalance: ending,
    });
    balance = ending;
  }

  if (rows.length >= MAX_MONTHS) return result('increasing');

  // Final month: whatever is left (now below the differential) is paid off.
  const paidOffRightAway = rows.length === 0;
  if (balance > 0) {
    rows.push({
      monthsToPayoff: rows.length + 1,
      monthlyStartingBalance: balance,
      availableIncome: ai,
      newBalance: 0, // the available income pays off the whole balance this month
      chargeableExp: ce,
      interest: 0,
      monthlyEndingBalance: 0,
    });
  }
  return result(paidOffRightAway ? 'immediate' : 'ok');
}
