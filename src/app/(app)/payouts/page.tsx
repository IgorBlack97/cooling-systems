import { orders } from "../../../modules/orders/app";
import { payouts } from "../../../modules/payouts/app";
import { requireSession } from "../../_lib/session";
import { type PayoutLine, PayoutsView } from "./payouts-view";

/** The same page for every account (AC-28): nothing here asks who is signed in beyond the session guard. */
export default async function PayoutsPage() {
  await requireSession();
  const all = orders();
  const facts = all.listOrders().map((o) => ({ orderId: o.id, payoutKop: o.payoutKop, paid: o.paymentStatus === "paid", cancelled: o.cancelled }));
  const overview = payouts().getPayouts(facts);
  const belowThreshold = new Set(all.listOrders().filter((o) => o.payoutBelowThreshold).map((o) => o.id));
  const people = new Map(all.getOrderSummaries(overview.rows.map((r) => r.orderId)).map((s) => [s.id, s]));

  const lineOf = (row: (typeof overview.rows)[number]): PayoutLine => ({
    orderId: row.orderId,
    orderNumber: people.get(row.orderId)?.orderNumber ?? 0,
    customerName: people.get(row.orderId)?.customerName ?? null,
    payoutKop: row.payoutKop,
    dueKop: row.dueKop,
    givenKop: row.givenKop,
    isGiven: row.isGiven,
    restKop: row.restKop,
    paid: row.paid,
    cancelled: row.cancelled,
    payoutBelowThreshold: belowThreshold.has(row.orderId),
  });
  const newestFirst = (a: PayoutLine, b: PayoutLine) => b.orderNumber - a.orderNumber;
  const rows = overview.rows.map((row) => ({ line: lineOf(row), kind: row.kind }));
  const of = (kind: string) => rows.filter((r) => r.kind === kind).map((r) => r.line).sort(newestFirst);

  return (
    <PayoutsView
      owedKop={overview.balance.owedKop}
      debtKop={overview.balance.debtKop}
      pendingKop={overview.pendingKop}
      due={of("due").filter((l) => l.paid && !l.cancelled)}
      pending={of("pending")}
      adjustments={of("adjustment")}
    />
  );
}
