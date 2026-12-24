import { expect } from "vitest";
import { computeProfit } from "../../src/modules/orders/domain/money";
import { createPayoutsService } from "../../src/modules/payouts/app";
import type { Db } from "../../src/shared/db/client";
import { divRoundHalfUp } from "../../src/shared/money";
import { assertBatchInvariant } from "./inventory-fixtures";

export { assertBatchInvariant };

type OrderRow = {
  id: string;
  number: number;
  origin: string;
  paid: number;
  cancelledAt: string | null;
  saleKop: number;
  taxExempt: number;
  coeff: number;
  pricePerGramKop: number;
  weightDg: number;
  printKop: number;
  costKop: number;
  netKop: number;
  payoutKop: number;
};

const orderRows = (db: Db): OrderRow[] =>
  db.$client
    .prepare(
      `SELECT id, order_number AS number, origin, payment_status = 'paid' AS paid, cancelled_at AS cancelledAt, sale_amount_kop AS saleKop,
              tax_exempt AS taxExempt, tax_coeff_hundredths AS coeff, price_per_gram_kop AS pricePerGramKop, print_weight_dg AS weightDg,
              print_cost_kop AS printKop, cost_kop AS costKop, net_profit_kop AS netKop, payout_kop AS payoutKop
       FROM orders ORDER BY order_number`,
    )
    .all() as OrderRow[];

const activeCostKop = (db: Db, orderId: string): number =>
  (db.$client.prepare("SELECT COALESCE(SUM(quantity * unit_price_kop), 0) AS s FROM allocations WHERE order_id = ? AND released_at IS NULL").get(orderId) as { s: number }).s;

/**
 * ADR-0005: what is stored for a system order equals what the domain computes from its allocations and its own snapshots.
 * A cancelled order has zero profit and payout and holds no active allocations; an imported order is never recalculated.
 */
export function assertOrdersRecomputed(db: Db): void {
  for (const o of orderRows(db)) {
    const label = `order #${o.number}`;
    if (o.origin === "imported") continue;
    if (o.cancelledAt !== null) {
      expect([o.netKop, o.payoutKop], `${label} cancelled money`).toEqual([0, 0]);
      expect(activeCostKop(db, o.id), `${label} cancelled allocations`).toBe(0);
      continue;
    }
    const printKop = divRoundHalfUp(o.weightDg * o.pricePerGramKop, 10);
    const costKop = activeCostKop(db, o.id) + printKop;
    const profit = computeProfit({ saleAmountKop: o.saleKop, taxCoeffHundredths: o.coeff, taxExempt: o.taxExempt === 1, costKop });
    expect({ print: o.printKop, cost: o.costKop, net: o.netKop, payout: o.payoutKop }, label).toEqual({
      print: printKop,
      cost: costKop,
      net: profit.netProfitKop,
      payout: profit.payoutKop,
    });
    for (const value of [o.printKop, o.costKop, o.netKop, o.payoutKop]) expect(Number.isInteger(value), `${label} whole kopecks`).toBe(true);
  }
}

/** The father's balance is Σdue − Σgiven, however it is read: straight from the rows and through the payouts service. */
export function assertBalance(db: Db): void {
  const sums = db.$client.prepare("SELECT COALESCE(SUM(due_kop), 0) AS due, COALESCE(SUM(given_kop), 0) AS given FROM payouts").get() as { due: number; given: number };
  const facts = orderRows(db).map((o) => ({ orderId: o.id, payoutKop: o.payoutKop, paid: o.paid === 1, cancelled: o.cancelledAt !== null }));
  const { balance } = createPayoutsService({ db }).getPayouts(facts);
  expect(balance.balanceKop).toBe(sums.due - sums.given);
  expect(balance.owedKop).toBe(Math.max(0, sums.due - sums.given));
  expect(balance.debtKop).toBe(Math.max(0, sums.given - sums.due));
  // The payout of a paid, not cancelled order that was not given matches the order: nothing drifts between the two modules.
  const rows = db.$client
    .prepare("SELECT o.payout_kop AS payoutKop, o.payment_status AS pay, o.cancelled_at AS cancelledAt, o.origin AS origin, p.due_kop AS due, p.is_given AS isGiven FROM payouts p JOIN orders o ON o.id = p.order_id")
    .all() as { payoutKop: number; pay: string; cancelledAt: string | null; origin: string; due: number; isGiven: number }[];
  for (const r of rows) {
    if (r.origin === "imported") continue;
    expect(r.due, "payout due follows the order").toBe(r.pay === "paid" && r.cancelledAt === null ? r.payoutKop : 0);
  }
}

/** All three invariants of QG-1; called after every step of a scenario. */
export function assertInvariants(db: Db): void {
  assertBatchInvariant(db);
  assertOrdersRecomputed(db);
  assertBalance(db);
}

/** Active allocations of one order as `batchId → quantity`, to compare "the very same batches". */
export function allocationsOf(db: Db, orderId: string): Record<string, number> {
  const rows = db.$client
    .prepare("SELECT batch_id AS batchId, SUM(quantity) AS q FROM allocations WHERE order_id = ? AND released_at IS NULL GROUP BY batch_id")
    .all(orderId) as { batchId: string; q: number }[];
  return Object.fromEntries(rows.map((r) => [r.batchId, r.q]));
}

/** Remaining quantity of each batch (initial − consumed before import − active allocations). */
export function remainingByBatch(db: Db): Record<string, number> {
  const rows = db.$client
    .prepare(
      `SELECT b.id, b.initial_quantity - b.consumed_before_import - COALESCE(SUM(CASE WHEN a.released_at IS NULL THEN a.quantity END), 0) AS remaining
       FROM batches b LEFT JOIN allocations a ON a.batch_id = b.id GROUP BY b.id`,
    )
    .all() as { id: string; remaining: number }[];
  return Object.fromEntries(rows.map((r) => [r.id, r.remaining]));
}
