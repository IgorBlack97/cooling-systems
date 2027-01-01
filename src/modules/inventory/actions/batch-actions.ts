"use server";

import { revalidatePath } from "next/cache";
import type { PoolConnection } from "mysql2/promise";
import { z } from "zod";
import { withTransaction } from "@/shared/db";
import { currentSession } from "@/shared/lib/session";
import { type ActionResult, fieldErrorsFrom } from "@/shared/lib/validation";
import { insertBatch, lockBatch, removeBatch, replaceBatch, takenQuantity, writeOff } from "../data/batches";
import { insertBatchEvent, listBatchEvents } from "../data/events";
import { type Batch, batchEditSchema, batchSchema, editedBatch } from "../domain/batch";
import { type BatchChange, batchChanges, type BatchEvent } from "../domain/history";

const idSchema = z.number().int().positive();

function invalid(error: z.ZodError): ActionResult {
  return { ok: false, fieldErrors: fieldErrorsFrom(error), message: "Партія не збережена, перевірте поля." };
}

function refused(message: string): ActionResult {
  return { ok: false, fieldErrors: {}, message };
}

const currentActor = async () => (await currentSession())?.name ?? null;

// Runs `change` on the locked batch and refreshes the stock page.
async function changeBatch(
  id: unknown,
  change: (connection: PoolConnection, batch: Batch, actor: string | null) => Promise<ActionResult>,
): Promise<ActionResult> {
  const batchId = idSchema.parse(id);
  const actor = await currentActor();
  const result = await withTransaction(async (connection) => {
    const batch = await lockBatch(connection, batchId);
    return batch ? change(connection, batch, actor) : refused("Цієї партії вже немає.");
  });
  revalidatePath("/inventory");
  return result;
}

// What may still change once live orders took parts from the batch; the rest is frozen.
const ALWAYS_EDITABLE: BatchChange["field"][] = ["name", "remaining", "trackingNumbers"];

async function refusalIfTaken(connection: PoolConnection, batchId: number): Promise<ActionResult | null> {
  const taken = await takenQuantity(connection, batchId);
  return taken > 0 ? refused(`З партії вже взято ${taken} шт., тому змінити можна лише назву, залишок і трек-номери.`) : null;
}

export async function createBatch(input: unknown): Promise<ActionResult> {
  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const actor = await currentActor();
  await withTransaction(async (connection) => {
    const id = await insertBatch(connection, parsed.data);
    await insertBatchEvent(connection, id, actor, { kind: "created", quantity: parsed.data.quantity });
  });
  revalidatePath("/inventory");
  return { ok: true, data: null };
}

export async function updateBatch(id: unknown, input: unknown): Promise<ActionResult> {
  const parsed = batchEditSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  return changeBatch(id, async (connection, batch, actor) => {
    if (batch.writtenOffAt) return refused("Партія списана. Щоб змінити її, поверніть її.");
    const after = editedBatch(batch, parsed.data);
    const changes = batchChanges(batch, after);
    if (changes.some(({ field }) => !ALWAYS_EDITABLE.includes(field))) {
      const refusal = await refusalIfTaken(connection, batch.id);
      if (refusal) return refusal;
    }
    if (changes.length) {
      await replaceBatch(connection, after);
      await insertBatchEvent(connection, batch.id, actor, { kind: "edited", changes });
    }
    return { ok: true, data: null };
  });
}

// The history goes with the batch.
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
  return changeBatch(id, async (connection, batch, actor) => {
    // A second window may have done it already.
    if (value !== Boolean(batch.writtenOffAt)) {
      await writeOff(connection, batch.id, value);
      await insertBatchEvent(connection, batch.id, actor, {
        kind: value ? "written_off" : "restored",
        quantity: batch.remaining,
      });
    }
    return { ok: true, data: null };
  });
}

// The units arrived, so orders can take them from now on.
export async function receiveBatch(id: unknown): Promise<ActionResult> {
  return changeBatch(id, async (connection, batch, actor) => {
    if (batch.writtenOffAt) return refused("Партія списана. Щоб отримати її, спершу поверніть її.");
    // A second window may have done it already.
    if (!batch.receivedAt) {
      const after = { ...batch, receivedAt: new Date() };
      await replaceBatch(connection, after);
      await insertBatchEvent(connection, batch.id, actor, { kind: "edited", changes: batchChanges(batch, after) });
    }
    return { ok: true, data: null };
  });
}

// Read when a batch is opened, so the stock page does not carry the history of every batch.
export async function readBatchHistory(id: unknown): Promise<BatchEvent[]> {
  return listBatchEvents(idSchema.parse(id));
}
