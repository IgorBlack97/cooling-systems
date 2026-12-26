"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/shared/lib/validation";
import { dismissWarning as writeDismissed } from "../data/cards";

export async function dismissWarning(orderId: unknown): Promise<ActionResult> {
  const id = z.int().positive().safeParse(orderId);
  if (!id.success) return { ok: false, fieldErrors: {}, message: "Такого замовлення немає." };

  await writeDismissed(id.data, new Date());
  revalidatePath("/orders");
  return { ok: true, data: null };
}
