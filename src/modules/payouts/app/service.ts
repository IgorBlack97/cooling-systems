import type { Db } from "../../../shared/db/client";
import { type ImportPayoutRow, importPayoutRows } from "./import-payouts";
import { runInTransaction, type UnitOfWork, uowDb } from "../../../shared/db/unit-of-work";
import { AppError } from "../../../shared/errors";
import { uuidv7 } from "../../../shared/ids";
import { type Balance, balanceOf, type BalanceRow, classify, type PayoutKind, pendingKop } from "../domain/balance";
import { dueFor, markGiven, onPaid, onUnpaid, type PayoutRow, restToGiveKop, unmarkGiven } from "../domain/payout";
import {
  balanceExcluding,
  findPayoutByOrder,
  insertPayoutRow,
  listPayoutRows,
  type PayoutRecord,
  updatePayoutRow,
} from "../infra/payouts-repo";

/** Facts about an order, supplied by the caller: `payouts` never reads the orders module. */
export type OrderFact = { orderId: string; payoutKop: number; paid: boolean; cancelled: boolean };

export type PayoutView = {
  orderId: string;
  dueKop: number;
  givenKop: number;
  isGiven: boolean;
  givenAt: string | null;
  payoutKop: number;
  paid: boolean;
  cancelled: boolean;
  /** Cash still to hand over (due − given, minus what the father's debt covers): one rule with «Віддано» (ADR-0006). */
  restKop: number;
  kind: PayoutKind;
};
export type PayoutsOverview = { rows: PayoutView[]; balance: Balance; pendingKop: number; adjustments: PayoutView[] };

const notFound = () => new AppError("payout.not_found", "Виплату за цим замовленням не знайдено");

export type PayoutsDeps = { db: Db; now?: () => Date };

export function createPayoutsService({ db, now = () => new Date() }: PayoutsDeps) {
  const stamp = () => now().toISOString();

  function insertFor(tx: Db, fact: OrderFact): void {
    insertPayoutRow(tx, {
      id: uuidv7(),
      orderId: fact.orderId,
      dueKop: dueFor(fact),
      givenKop: 0,
      lastGivenKop: 0,
      isGiven: 0,
      givenAt: null,
      createdAt: stamp(),
      updatedAt: stamp(),
    });
  }

  const asRow = (record: PayoutRecord, fact: OrderFact): PayoutRow => ({
    dueKop: record.dueKop,
    givenKop: record.givenKop,
    lastGivenKop: record.lastGivenKop,
    isGiven: record.isGiven === 1,
    paid: fact.paid,
    cancelled: fact.cancelled,
  });

  return {
    /** Inside the order-creating transaction. One payout per order. */
    createPayout(uow: UnitOfWork, fact: OrderFact): void {
      const tx = uowDb(uow);
      if (findPayoutByOrder(tx, fact.orderId)) throw new AppError("payout.exists", "Виплата за цим замовленням уже є");
      insertFor(tx, fact);
    },

    /** Brings `due` in line with the order's facts; `given` is never touched here (ADR-0006). */
    /** One-time import: payouts as transferred, inside the caller's transaction. */
    importPayouts(uow: UnitOfWork, rows: readonly ImportPayoutRow[]): void {
      importPayoutRows(uow, rows, stamp());
    },

    syncDue(uow: UnitOfWork, fact: OrderFact): void {
      const tx = uowDb(uow);
      const record = findPayoutByOrder(tx, fact.orderId);
      if (!record) return insertFor(tx, fact);
      const next = fact.paid && !fact.cancelled ? onPaid(asRow(record, fact), fact.payoutKop) : onUnpaid(asRow(record, fact));
      updatePayoutRow(tx, fact.orderId, { dueKop: next.dueKop, isGiven: next.isGiven ? 1 : 0, updatedAt: stamp() });
    },

    markGiven(fact: OrderFact): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const record = findPayoutByOrder(tx, fact.orderId);
        if (!record) throw notFound();
        const next = markGiven(asRow(record, fact), balanceExcluding(tx, fact.orderId));
        if (record.isGiven === 1 && next.givenKop === record.givenKop) return;
        updatePayoutRow(tx, fact.orderId, { givenKop: next.givenKop, lastGivenKop: next.lastGivenKop, isGiven: 1, givenAt: stamp(), updatedAt: stamp() });
      });
    },

    unmarkGiven(fact: OrderFact): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const record = findPayoutByOrder(tx, fact.orderId);
        if (!record) throw notFound();
        const next = unmarkGiven(asRow(record, fact));
        updatePayoutRow(tx, fact.orderId, { givenKop: next.givenKop, lastGivenKop: next.lastGivenKop, isGiven: 0, givenAt: null, updatedAt: stamp() });
      });
    },

    /** One reading for the payouts screen; the same for every account (AC-28). */
    getPayouts(facts: readonly OrderFact[]): PayoutsOverview {
      const byOrder = new Map(facts.map((f) => [f.orderId, f]));
      const records = listPayoutRows(db);
      const balanceKop = balanceOf(records).balanceKop;
      const rows: PayoutView[] = records.map((r) => {
        const fact = byOrder.get(r.orderId) ?? { orderId: r.orderId, payoutKop: r.dueKop, paid: r.dueKop > 0, cancelled: false };
        const balanceRow: BalanceRow = { dueKop: r.dueKop, givenKop: r.givenKop, paid: fact.paid, cancelled: fact.cancelled, payoutKop: fact.payoutKop };
        const payoutRow: PayoutRow = { dueKop: r.dueKop, givenKop: r.givenKop, lastGivenKop: r.lastGivenKop, isGiven: r.isGiven === 1, paid: fact.paid, cancelled: fact.cancelled };
        return {
          orderId: r.orderId,
          dueKop: r.dueKop,
          givenKop: r.givenKop,
          isGiven: r.isGiven === 1,
          givenAt: r.givenAt,
          payoutKop: fact.payoutKop,
          paid: fact.paid,
          cancelled: fact.cancelled,
          restKop: restToGiveKop(payoutRow, balanceKop - (r.dueKop - r.givenKop)),
          kind: classify(balanceRow),
        };
      });
      return {
        rows,
        balance: balanceOf(rows),
        pendingKop: pendingKop(rows),
        adjustments: rows.filter((r) => r.kind === "adjustment"),
      };
    },
  };
}

export type PayoutsService = ReturnType<typeof createPayoutsService>;
