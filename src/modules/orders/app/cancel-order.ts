import type { Db } from "../../../shared/db/client";
import { runInTransaction, uowDb } from "../../../shared/db/unit-of-work";
import { AppError } from "../../../shared/errors";
import { createInventoryService } from "../../inventory/app";
import { createPayoutsService } from "../../payouts/app";
import { assertCanCancel, type OrderState } from "../domain/lifecycle";
import { parseKopecks } from "../domain/parse";
import { findOrderRow, updateOrderRow } from "../infra/orders-repo";

export type CancelOrderDeps = { db: Db; now?: () => Date };

export function createCancelOrderService({ db, now = () => new Date() }: CancelOrderDeps) {
  const inventory = createInventoryService({ db, now });
  const payouts = createPayoutsService({ db, now });

  function load(tx: Db, orderId: string) {
    const row = findOrderRow(tx, orderId);
    if (!row) throw new AppError("order.not_found", "Замовлення не знайдено");
    const state: OrderState = {
      origin: row.origin as OrderState["origin"],
      paymentStatus: row.paymentStatus as OrderState["paymentStatus"],
      deliveryStatus: row.deliveryStatus as OrderState["deliveryStatus"],
      cancelledAt: row.cancelledAt,
    };
    return { row, state };
  }

  return {
    /**
     * One transaction: the components go back to the very batches they came from, profit and payout become
     * zero, the payout `due` is voided and `given` stays so the balance shows it as a line (AC-29, AC-32).
     * The order number stays used, because orders are never deleted.
     */
    cancelOrder(orderId: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const { state } = load(tx, orderId);
        assertCanCancel(state);
        inventory.releaseAllocations(uow, orderId);
        const stamp = now().toISOString();
        updateOrderRow(tx, orderId, { cancelledAt: stamp, netProfitKop: 0, payoutKop: 0, updatedAt: stamp });
        payouts.syncDue(uow, { orderId, payoutKop: 0, paid: state.paymentStatus === "paid", cancelled: true });
      });
    },

    /** The loss of a cancelled order is its own field: no effect on the payout or the father's balance (AC-33). */
    setLoss(orderId: string, rawAmount: string | number): void {
      const text = String(rawAmount ?? "").trim();
      const lossKop = text === "" ? null : parseKopecks(text, "loss");
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const { state } = load(tx, orderId);
        if (state.cancelledAt === null) {
          throw new AppError("order.not_cancelled", "Збиток можна внести лише для скасованого замовлення");
        }
        updateOrderRow(tx, orderId, { lossKop, updatedAt: now().toISOString() });
      });
    },
  };
}

export type CancelOrderService = ReturnType<typeof createCancelOrderService>;
