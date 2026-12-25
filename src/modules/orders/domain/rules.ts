import type { OrderStatus } from "./order";

export type OrderState = { status: OrderStatus; paidAt: Date | null; deletedAt: Date | null };

// "amounts" is an edit that changes money or parts; "edit" is any other change.
export type OrderAction = "edit" | "amounts" | "status" | "paid" | "cancel" | "delete";

// The rule that forbids the action, or null when it is allowed.
export function refusal(order: OrderState, action: OrderAction): string | null {
  if (order.deletedAt) return "Видалене замовлення не змінюється.";
  if (order.status === "cancelled" && action !== "delete") {
    return "Скасоване замовлення не відновлюється, створіть нове.";
  }
  // A mark that is already there can always be cleared.
  if (order.status === "accepted" && action === "paid" && !order.paidAt) {
    return "Виплату позначають після відправлення замовлення.";
  }
  if (order.paidAt && action === "amounts") {
    return "Суми виплаченого замовлення незмінні, спершу зніміть позначку.";
  }
  return null;
}

// Only a shipped or done order may carry the paid mark.
export function statusRefusal(order: OrderState, next: OrderStatus): string | null {
  return order.paidAt && next === "accepted" ? "Замовлення вже виплачене, спершу зніміть позначку." : null;
}

// Both sides must hold normalised values, as the schema and the database return them.
export type AmountFields = {
  weightGrams: string;
  kitCount: number;
  salePrice: string;
  gramPrice: string;
  taxPercent: string;
  taxExempt: boolean;
  ownerFeePerKit: string;
  extraCost: string;
  contractorManual: string | null;
  parts: readonly { batchId: number; quantity: number }[];
};

function fingerprint(fields: AmountFields): string {
  const parts = fields.parts
    .map(({ batchId, quantity }) => `${batchId}x${quantity}`)
    .sort()
    .join();
  return JSON.stringify([
    fields.weightGrams,
    fields.kitCount,
    fields.salePrice,
    fields.gramPrice,
    fields.taxPercent,
    fields.taxExempt,
    fields.ownerFeePerKit,
    fields.extraCost,
    fields.contractorManual,
    parts,
  ]);
}

export function amountsChanged(saved: AmountFields, next: AmountFields): boolean {
  return fingerprint(saved) !== fingerprint(next);
}
