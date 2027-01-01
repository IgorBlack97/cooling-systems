import { revalidatePath } from "next/cache";
import type { PoolConnection } from "mysql2/promise";
import { z } from "zod";
import { getOrderParts } from "@/modules/inventory";
import { withTransaction } from "@/shared/db";
import { currentSession } from "@/shared/lib/session";
import type { ActionResult } from "@/shared/lib/validation";
import { insertEvent } from "../data/events";
import { lockOrder, type Order } from "../data/orders";
import { describeChange } from "../domain/history";
import { type OrderAction, refusal } from "../domain/rules";

export function refused(message: string): ActionResult<never> {
  return { ok: false, fieldErrors: {}, message };
}

async function snapshot(connection: PoolConnection, order: Order) {
  return { ...order, parts: await getOrderParts(order.id, connection) };
}

// Runs `change` on the locked order once its state allows the action. What it did goes to the
// history from here, by comparing the order before and after, so no action can forget to record it.
export async function changeOrder(
  id: unknown,
  action: OrderAction,
  change: (connection: PoolConnection, order: Order, actor: string | null) => Promise<ActionResult>,
): Promise<ActionResult> {
  const orderId = z.number().int().positive().parse(id);
  const actor = (await currentSession())?.name ?? null;
  const result = await withTransaction(async (connection) => {
    const order = await lockOrder(connection, orderId);
    if (!order) return refused("Такого замовлення немає.");
    const rule = refusal(order, action);
    if (rule) return refused(rule);

    const before = await snapshot(connection, order);
    const changed = await change(connection, order, actor);
    if (!changed.ok) return changed;
    const event = describeChange(before, await snapshot(connection, (await lockOrder(connection, orderId))!));
    if (event) await insertEvent(connection, orderId, actor, event);
    return changed;
  });

  // Also after a refusal: the page the owner is looking at is out of date.
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/inventory");
  return result;
}
