import { AppError } from "../../../shared/errors";

/** One payout row per order. `paid`/`cancelled` are the order's facts, handed in by `orders`. */
export type PayoutRow = {
  dueKop: number;
  givenKop: number;
  /** The cash the last «віддано» mark added to `givenKop`: the only part «Зняти відмітку» takes back (ADR-0006). */
  lastGivenKop: number;
  isGiven: boolean;
  paid: boolean;
  cancelled: boolean;
};

function assertKop(value: number): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new AppError("payout.invalid_amount", "Сума виплати має бути цілою кількістю копійок не менше нуля");
  }
}

/** What the order's payout currently owes the father: the payout if paid and not cancelled, else 0. */
export function dueFor(input: { payoutKop: number; paid: boolean; cancelled: boolean }): number {
  assertKop(input.payoutKop);
  return input.paid && !input.cancelled ? input.payoutKop : 0;
}

/**
 * The cash still to be handed over for this row: what is missing (`due − given`) minus what the father's debt covers.
 * `balanceWithoutThisKop` is the father's balance without this order; a negative one is his debt (ADR-0006).
 * One rule for «Віддано», «Віддати решту» and the figure the payouts screen shows.
 */
export function restToGiveKop(row: PayoutRow, balanceWithoutThisKop: number): number {
  if (!row.paid || row.cancelled) return 0;
  assertKop(row.dueKop);
  const outstandingKop = Math.max(0, row.dueKop - row.givenKop);
  const debtKop = Math.max(0, -balanceWithoutThisKop);
  return outstandingKop - Math.min(outstandingKop, debtKop);
}

/**
 * Marks the payout as given. A negative balance without this order is the father's debt: it offsets what is still
 * outstanding first, so only the rest is real cash (ADR-0006).
 * What was given before is never lowered: only the missing part is handed over now, so a payout
 * that was paid again after an unpay, or whose due grew, cannot wipe cash or another order's debt.
 */
export function markGiven(row: PayoutRow, balanceWithoutThisKop: number): PayoutRow {
  if (!row.paid || row.cancelled) {
    throw new AppError("payout.not_payable", "Виплата належить лише тоді, коли замовлення оплачене");
  }
  const addedKop = restToGiveKop(row, balanceWithoutThisKop);
  return { ...row, givenKop: row.givenKop + addedKop, lastGivenKop: addedKop, isGiven: true };
}

/**
 * Undoing a mistaken "given": back to "not given" and due again (AC-70). Only what the last mark added is taken back,
 * so cash handed over before it (e.g. before an unpay and a repay, AC-54, AC-71) stays in `givenKop` (ADR-0006, TBD-5).
 * Only a given, payable row can be undone.
 */
export function unmarkGiven(row: PayoutRow): PayoutRow {
  if (!row.paid || row.cancelled) {
    throw new AppError("payout.not_payable", "Виплата належить лише тоді, коли замовлення оплачене");
  }
  if (!row.isGiven) throw new AppError("payout.not_given", "Виплату не позначено як віддану");
  return { ...row, givenKop: row.givenKop - Math.min(row.lastGivenKop, row.givenKop), lastGivenKop: 0, isGiven: false };
}

/** The order was unpaid or cancelled: nothing is due, the given amount stays as a separate line (AC-54, AC-32). */
export function onUnpaid(row: PayoutRow): PayoutRow {
  return { ...row, dueKop: 0, isGiven: false };
}

/** Paid again: due returns, the given amount stays and is credited automatically (AC-71). */
export function onPaid(row: PayoutRow, payoutKop: number): PayoutRow {
  assertKop(payoutKop);
  return { ...row, dueKop: payoutKop };
}
