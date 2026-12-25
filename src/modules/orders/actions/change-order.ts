import { revalidatePath } from "next/cache";
import type { PoolConnection } from "mysql2/promise";
import { z } from "zod";
import { withTransaction } from "@/shared/db";
import type { ActionResult } from "@/shared/lib/validation";
import { lockOrder, type Order } from "../data/orders";
import { type OrderAction, refusal } from "../domain/rules";

export function refused(message: string): ActionResult<never> {
  return { ok: false, fieldErrors: {}, message };
}

// Runs `change` on the locked order once its state allows the action.
export async function changeOrder(
  id: unknown,
  action: OrderAction,
  change: (connection: PoolConnection, order: Order) => Promise<ActionResult>,
): Promise<ActionResult> {
  const orderId = z.number().int().positive().parse(id);
  const result = await withTransaction(async (connection) => {
    const order = await lockOrder(connection, orderId);
    if (!order) return refused("Такого замовлення немає.");
    const rule = refusal(order, action);
    return rule ? refused(rule) : change(connection, order);
  });

  // Also after a refusal: the page the owner is looking at is out of date.
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/inventory");
  return result;
}
