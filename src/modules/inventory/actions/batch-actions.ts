"use server";

import { revalidatePath } from "next/cache";
import type { PoolConnection } from "mysql2/promise";
import { z } from "zod";
import { withTransaction } from "@/shared/db";
import { type ActionResult, fieldErrorsFrom } from "@/shared/lib/validation";
import {
  insertBatch,
  lockBatch,
  removeBatch,
  replaceBatch,
  takenQuantity,
  writeName,
  writeOff,
  writeStock,
} from "../data/batches";
import { type Batch, batchNameSchema, batchSchema, correctedStock, remainingSchema } from "../domain/batch";

const idSchema = z.number().int().positive();

function invalid(error: z.ZodError): ActionResult {
  return { ok: false, fieldErrors: fieldErrorsFrom(error), message: "Партія не збережена, перевірте поля." };
}

function refused(message: string): ActionResult {
  return { ok: false, fieldErrors: {}, message };
}

// Runs `change` on the locked batch and refreshes the stock page.
async function changeBatch(
  id: unknown,
  change: (connection: PoolConnection, batch: Batch) => Promise<ActionResult>,
): Promise<ActionResult> {
  const batchId = idSchema.parse(id);
  const result = await withTransaction(async (connection) => {
    const batch = await lockBatch(connection, batchId);
    return batch ? change(connection, batch) : refused("Цієї партії вже немає.");
  });
  revalidatePath("/inventory");
  return result;
}

// A batch that live orders took parts from is frozen, except its name and remaining units.
async function refusalIfTaken(connection: PoolConnection, batchId: number): Promise<ActionResult | null> {
  const taken = await takenQuantity(connection, batchId);
  return taken > 0 ? refused(`З партії вже взято ${taken} шт., тому змінити можна лише назву й залишок.`) : null;
}

export async function createBatch(input: unknown): Promise<ActionResult> {
  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  await insertBatch(parsed.data);
  revalidatePath("/inventory");
  return { ok: true, data: null };
}

export async function updateBatch(id: unknown, input: unknown): Promise<ActionResult> {
  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  return changeBatch(id, async (connection, batch) => {
    const refusal = await refusalIfTaken(connection, batch.id);
    if (refusal) return refusal;
    await replaceBatch(connection, batch.id, parsed.data);
    // A new bought quantity starts the stock over; other edits keep a manual correction.
    if (parsed.data.quantity !== batch.quantity) {
      await writeStock(connection, batch.id, { remaining: parsed.data.quantity, correction: 0 });
    }
    return { ok: true, data: null };
  });
}

export async function renameBatch(id: unknown, input: unknown): Promise<ActionResult> {
  const parsed = batchNameSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  return changeBatch(id, async (connection, batch) => {
    await writeName(connection, batch.id, parsed.data.name);
    return { ok: true, data: null };
  });
}

export async function deleteBatch(id: unknown): Promise<ActionResult> {
  return changeBatch(id, async (connection, batch) => {
    const refusal = await refusalIfTaken(connection, batch.id);
    if (refusal) return refusal;
    await removeBatch(connection, batch.id);
    return { ok: true, data: null };
  });
}

// Takes the batch out of the stock or puts it back; its units stay recorded.
export async function setBatchWrittenOff(id: unknown, writtenOff: unknown): Promise<ActionResult> {
  const value = z.boolean().parse(writtenOff);
  return changeBatch(id, async (connection, batch) => {
    await writeOff(connection, batch.id, value);
    return { ok: true, data: null };
  });
}

export async function setRemaining(id: unknown, input: unknown): Promise<ActionResult> {
  const parsed = remainingSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  return changeBatch(id, async (connection, batch) => {
    await writeStock(connection, batch.id, correctedStock(batch, parsed.data.remaining));
    return { ok: true, data: null };
  });
}
