"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withTransaction } from "@/shared/db";
import { currentSession } from "@/shared/lib/session";
import { type ActionResult, fieldErrorsFrom } from "@/shared/lib/validation";
import { insertEvent } from "../data/events";
import { findByTtn, findOrderIdByFormKey, insertOrder } from "../data/orders";
import type { OrderStatus } from "../domain/order";
import { NOT_SAVED, orderSchema } from "../domain/order-schema";
import { savePartsAndAmounts, ShortStock, shortStockResult } from "./save-parts";

function isRepeatedForm(error: unknown) {
  const { code, message } = error as { code?: string; message?: string };
  return code === "ER_DUP_ENTRY" && message?.includes("uq_orders_form_key");
}

// `formKey` is issued once per opened form, so a double submit saves one order.
export async function createOrder(formKey: unknown, input: unknown): Promise<ActionResult<{ id: number }>> {
  const key = z.uuid().parse(formKey);
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error), message: NOT_SAVED };
  }

  const actor = (await currentSession())?.name ?? null;
  let id: number;
  try {
    // The order row goes first: a second submit waits on its unique key, not on the stock.
    id = await withTransaction(async (connection) => {
      const orderId = await insertOrder(connection, key, parsed.data);
      await savePartsAndAmounts(connection, orderId, parsed.data, actor);
      await insertEvent(connection, orderId, actor, { kind: "created", changes: [] });
      return orderId;
    });
  } catch (error) {
    if (error instanceof ShortStock) return shortStockResult(error, parsed.data);
    const existing = isRepeatedForm(error) ? await findOrderIdByFormKey(key) : null;
    if (existing === null) throw error;
    id = existing;
  }

  revalidatePath("/orders");
  revalidatePath("/inventory");
  return { ok: true, data: { id } };
}

// Read before saving, so the form can ask the owner to confirm a repeated TTN.
export async function checkTtn(ttn: unknown, excludeId?: unknown): Promise<{ id: number; status: OrderStatus }[]> {
  return findByTtn(
    z.string().trim().parse(ttn),
    z.number().int().positive().optional().parse(excludeId) ?? 0,
  );
}
