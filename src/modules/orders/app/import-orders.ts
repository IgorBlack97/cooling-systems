import { type UnitOfWork, uowDb } from "../../../shared/db/unit-of-work";
import { uuidv7 } from "../../../shared/ids";
import type { DeliveryStatus, PaymentStatus } from "../domain/lifecycle";
import { insertOrderRow } from "../infra/orders-repo";
import { insertSourceRow, listSourceRows } from "../infra/sources-repo";

export type ImportOrderRow = {
  orderNumber: number;
  /** The name written in the spreadsheet, if any. */
  title: string | null;
  sourceName: string;
  customerName: string | null;
  trackingNumber: string | null;
  paymentStatus: PaymentStatus;
  deliveryStatus: DeliveryStatus;
  saleKop: number;
  costKop: number;
  taxCoeffHundredths: number;
  netProfitKop: number;
  payoutKop: number;
};

/**
 * Writes the orders of the one-time import inside the caller's transaction with `origin = imported`, the
 * sheet's order numbers and the stored money as it is: nothing is recalculated (ADR-0005). Order sources are
 * created by name. Returns the new ids by order number for the payouts.
 */
export function importOrderRows(uow: UnitOfWork, rows: readonly ImportOrderRow[], stamp: string): Map<number, string> {
  const tx = uowDb(uow);
  const sourceIds = new Map(listSourceRows(tx, true).map((s) => [s.name, s.id]));
  const ids = new Map<number, string>();

  for (const row of rows) {
    let sourceId = sourceIds.get(row.sourceName);
    if (!sourceId) {
      sourceId = uuidv7();
      insertSourceRow(tx, { id: sourceId, name: row.sourceName, archivedAt: null, createdAt: stamp, updatedAt: stamp });
      sourceIds.set(row.sourceName, sourceId);
    }
    const id = uuidv7();
    insertOrderRow(tx, {
      id,
      orderNumber: row.orderNumber,
      origin: "imported",
      sourceId,
      customerName: row.customerName,
      trackingNumber: row.trackingNumber,
      title: row.title,
      paymentStatus: row.paymentStatus,
      deliveryStatus: row.deliveryStatus,
      cancelledAt: null,
      lossKop: null,
      saleAmountKop: row.saleKop,
      taxExempt: 0,
      taxCoeffHundredths: row.taxCoeffHundredths,
      pricePerGramKop: 0,
      printWeightDg: 0,
      printCostKop: 0,
      costKop: row.costKop,
      netProfitKop: row.netProfitKop,
      payoutKop: row.payoutKop,
      createdAt: stamp,
      updatedAt: stamp,
    });
    ids.set(row.orderNumber, id);
  }
  return ids;
}
