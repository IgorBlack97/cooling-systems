export type BalanceRow = {
  dueKop: number;
  givenKop: number;
  paid: boolean;
  cancelled: boolean;
  payoutKop: number; // the order's payout, whether or not it is due yet
};

export type Balance = { balanceKop: number; owedKop: number; debtKop: number };

/** Σdue − Σgiven. Negative means the father owes the owner (AC-32); it is repaid by new paid payouts (AC-50). */
export function balanceOf(rows: readonly Pick<BalanceRow, "dueKop" | "givenKop">[]): Balance {
  const balanceKop = rows.reduce((sum, r) => sum + r.dueKop - r.givenKop, 0);
  return { balanceKop, owedKop: Math.max(0, balanceKop), debtKop: Math.max(0, -balanceKop) };
}

/** Expected payouts of unpaid, live orders: shown apart, not part of the balance (AC-27). */
export function pendingKop(rows: readonly BalanceRow[]): number {
  return rows.filter((r) => r.dueKop === 0 && r.givenKop === 0 && !r.paid && !r.cancelled).reduce((s, r) => s + r.payoutKop, 0);
}

export type PayoutKind = "pending" | "due" | "adjustment";

/** Which block of the payouts screen the row belongs to. */
export function classify(row: BalanceRow): PayoutKind {
  if (row.givenKop > row.dueKop) return "adjustment";
  if (!row.paid && !row.cancelled) return "pending";
  return "due";
}
