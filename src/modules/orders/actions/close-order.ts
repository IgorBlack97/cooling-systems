"use server";

import { z } from "zod";
import { returnOrderParts } from "@/modules/inventory";
import type { ActionResult } from "@/shared/lib/validation";
import { writeCancelled, writeDeleted, writePaid } from "../data/orders";
import { changeOrder } from "./change-order";

export async function cancelOrder(id: unknown): Promise<ActionResult> {
  return changeOrder(id, "cancel", async (connection, order, actor) => {
    await returnOrderParts(connection, order.id, actor);
    await writeCancelled(connection, order.id);
    return { ok: true, data: null };
  });
}

// The order stays in the database with its amounts, outside lists and totals.
export async function deleteOrder(id: unknown): Promise<ActionResult> {
  return changeOrder(id, "delete", async (connection, order, actor) => {
    // Skips lines a cancellation has already returned.
    await returnOrderParts(connection, order.id, actor);
    await writeDeleted(connection, order.id);
    return { ok: true, data: null };
  });
}

export async function setOrderPaid(id: unknown, paid: unknown): Promise<ActionResult> {
  const mark = z.boolean().parse(paid);

  return changeOrder(id, "paid", async (connection, order) => {
    await writePaid(connection, order.id, mark);
    return { ok: true, data: null };
  });
}
