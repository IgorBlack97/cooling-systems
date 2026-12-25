import { AppError } from "../../../shared/errors";

export type OrderOrigin = "system" | "imported";
export type PaymentStatus = "unpaid" | "paid";
export type DeliveryStatus = "not_shipped" | "shipped" | "received";

export type OrderState = {
  origin: OrderOrigin;
  paymentStatus: PaymentStatus;
  deliveryStatus: DeliveryStatus;
  cancelledAt: string | null;
};

/** Largest number ever issued (imported ones included) + 1; orders are never deleted, so no number repeats. */
export function nextOrderNumber(maxIssued: number): number {
  if (!Number.isInteger(maxIssued) || maxIssued < 0) {
    throw new AppError("order.number_invalid", "Найбільший виданий номер замовлення має бути цілим числом не менше нуля");
  }
  return maxIssued + 1;
}

function assertLive(order: OrderState): void {
  if (order.cancelledAt !== null) {
    throw new AppError("order.cancelled", "Замовлення скасоване: його статуси й склад не змінюються");
  }
}

const receivedLocked = () =>
  new AppError("order.received_locked", "Для отриманого замовлення відмітки «відправлено» й «оплачено» не знімаються");

export function applyDelivery(order: OrderState, to: DeliveryStatus): OrderState {
  assertLive(order);
  if (to === order.deliveryStatus) return { ...order };
  if (order.deliveryStatus === "received") throw receivedLocked();
  if (to === "received" && order.deliveryStatus !== "shipped") {
    throw new AppError("order.not_shipped", "Спершу замовлення має бути відправлене");
  }
  return { ...order, deliveryStatus: to };
}

export function applyPayment(order: OrderState, paid: boolean): OrderState {
  assertLive(order);
  if (!paid && order.deliveryStatus === "received") throw receivedLocked();
  return { ...order, paymentStatus: paid ? "paid" : "unpaid" };
}

/** Kit composition and print weight: only before shipping, never for imported or cancelled orders. */
export function assertCanEditComposition(order: OrderState): void {
  assertLive(order);
  if (order.origin === "imported") {
    throw new AppError(
      "order.imported_locked",
      "Компоненти перенесеного замовлення не прив'язані до партій системи, тож склад змінити не можна",
    );
  }
  if (order.deliveryStatus !== "not_shipped") {
    throw new AppError(
      "order.shipped_locked",
      "Після відправлення склад комплекту й вага друку не змінюються; лишається скасування замовлення",
    );
  }
}

/** Customer, source, tracking number and sale amount stay editable until the order is cancelled. */
export function assertCanEditFields(order: OrderState): void {
  assertLive(order);
}

/**
 * Sale amount and the tax-exempt flag of an imported order stay as transferred: its profit, payout and coefficient
 * are frozen (AC-40, AC-51, ADR-0005), and recalculating them would move the father's balance.
 */
export function assertCanChangeMoney(order: OrderState): void {
  assertLive(order);
  if (order.origin === "imported") {
    throw new AppError(
      "order.imported_locked",
      "Суму й позначку «без податку» перенесеного замовлення змінити не можна: прибуток і виплата збережені як перенесено",
    );
  }
}

export function assertCanCancel(order: OrderState): void {
  assertLive(order);
  if (order.origin === "imported") {
    throw new AppError(
      "order.imported_locked",
      "Компоненти перенесеного замовлення не прив'язані до партій системи, тож їх не можна повернути на склад",
    );
  }
}
