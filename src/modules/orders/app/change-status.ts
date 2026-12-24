import type { Db } from "../../../shared/db/client";
import { runInTransaction, uowDb } from "../../../shared/db/unit-of-work";
import { AppError } from "../../../shared/errors";
import { createPayoutsService } from "../../payouts/app";
import { applyDelivery, applyPayment, type DeliveryStatus, type OrderState } from "../domain/lifecycle";
import { findOrderRow, updateOrderRow } from "../infra/orders-repo";

export type OrderStatusDeps = { db: Db; now?: () => Date };

const clean = (value: string | null | undefined) => {
  const text = value?.trim();
  return text ? text : null;
};

export function createOrderStatusService({ db, now = () => new Date() }: OrderStatusDeps) {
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
     * Payment and the payout move together in one transaction: marking paid makes the payout due,
     * unmarking zeroes `due` and resets "given" while the given amount stays as a balance line (ADR-0006).
     * Stored money is never recalculated, so imported orders behave the same way (AC-51).
     */
    setPayment(orderId: string, paid: boolean): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const { row, state } = load(tx, orderId);
        const next = applyPayment(state, paid);
        if (next.paymentStatus === state.paymentStatus) return;
        updateOrderRow(tx, orderId, { paymentStatus: next.paymentStatus, updatedAt: now().toISOString() });
        payouts.syncDue(uow, { orderId, payoutKop: row.payoutKop, paid, cancelled: false });
      });
    },

    /** Delivery never touches payment; a tracking number is optional, kept when going back to "not shipped". */
    setDelivery(orderId: string, status: DeliveryStatus, trackingNumber?: string | null): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const { state } = load(tx, orderId);
        const next = applyDelivery(state, status);
        const tracking = trackingNumber === undefined ? undefined : clean(trackingNumber);
        if (next.deliveryStatus === state.deliveryStatus && tracking === undefined) return;
        updateOrderRow(tx, orderId, {
          deliveryStatus: next.deliveryStatus,
          ...(tracking !== undefined && { trackingNumber: tracking }),
          updatedAt: now().toISOString(),
        });
      });
    },
  };
}

export type OrderStatusService = ReturnType<typeof createOrderStatusService>;
