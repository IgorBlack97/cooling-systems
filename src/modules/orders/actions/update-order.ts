"use server";

import { z } from "zod";
import { getOrderParts } from "@/modules/inventory";
import { type ActionResult, fieldErrorsFrom } from "@/shared/lib/validation";
import { updateForm, writeStatus } from "../data/orders";
import { OPEN_STATUSES } from "../domain/order";
import { NOT_SAVED, orderSchema } from "../domain/order-schema";
import { amountsChanged, refusal, statusRefusal } from "../domain/rules";
import { changeOrder, refused } from "./change-order";
import { savePartsAndAmounts, ShortStock, shortStockResult } from "./save-parts";

export async function updateOrder(id: unknown, input: unknown): Promise<ActionResult> {
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error), message: NOT_SAVED };
  }
  const data = parsed.data;

  try {
    return await changeOrder(id, "edit", async (connection, order, actor) => {
      const parts = await getOrderParts(order.id, connection);
      // Untouched amounts stay exactly as saved; only the other fields are written.
      const changed = amountsChanged({ ...order, parts }, data);
      if (changed) {
        const rule = refusal(order, "amounts");
        if (rule) return refused(rule);
      }
      await updateForm(connection, order.id, data);
      if (changed) await savePartsAndAmounts(connection, order.id, data, actor);
      return { ok: true, data: null };
    });
  } catch (error) {
    if (error instanceof ShortStock) return shortStockResult(error, data);
    throw error;
  }
}

// Cancelling is a separate action: it returns the parts and zeroes the amounts.
export async function setOrderStatus(id: unknown, status: unknown): Promise<ActionResult> {
  const next = z.enum(OPEN_STATUSES).parse(status);

  return changeOrder(id, "status", async (connection, order) => {
    const rule = statusRefusal(order, next);
    if (rule) return refused(rule);
    await writeStatus(connection, order.id, next);
    return { ok: true, data: null };
  });
}
