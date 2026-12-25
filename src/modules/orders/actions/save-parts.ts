import type { PoolConnection } from "mysql2/promise";
import { setOrderParts, type Shortage } from "@/modules/inventory";
import { type ActionResult, type FieldErrors } from "@/shared/lib/validation";
import { writeAmounts } from "../data/orders";
import { calculateAmounts } from "../domain/amounts";
import type { OrderData } from "../domain/order-schema";

export const NOT_SAVED = "Замовлення не збережене, перевірте поля.";

// Thrown to roll the whole transaction back.
export class ShortStock extends Error {
  constructor(readonly shortages: Shortage[]) {
    super("Not enough stock");
  }
}

// Takes the parts and stores the amounts computed from their copied prices.
export async function savePartsAndAmounts(connection: PoolConnection, orderId: number, data: OrderData) {
  const result = await setOrderParts(connection, orderId, data.parts);
  if (!result.ok) throw new ShortStock(result.shortages);
  await writeAmounts(connection, orderId, calculateAmounts({ ...data, parts: result.parts }));
}

export function shortStockResult(error: ShortStock, data: OrderData): ActionResult<never> {
  const fieldErrors: FieldErrors = {};
  for (const { batchId, available } of error.shortages) {
    const index = data.parts.findIndex((part) => part.batchId === batchId);
    const key = index < 0 ? "parts" : `parts.${index}.quantity`;
    fieldErrors[key] = `Не можна взяти більше за залишок. Доступно: ${available}`;
  }
  return { ok: false, fieldErrors, message: NOT_SAVED };
}
