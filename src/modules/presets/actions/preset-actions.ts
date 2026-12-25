"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, fieldErrorsFrom } from "@/shared/lib/validation";
import { insertPreset, removePreset, replacePreset } from "../data/presets";
import { presetSchema } from "../domain/preset";

const idSchema = z.number().int().positive();

function invalid(error: z.ZodError): ActionResult {
  return { ok: false, fieldErrors: fieldErrorsFrom(error), message: "Шаблон не збережений, перевірте поля." };
}

export async function createPreset(input: unknown): Promise<ActionResult> {
  const parsed = presetSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  await insertPreset(parsed.data);
  revalidatePath("/settings");
  return { ok: true, data: null };
}

export async function updatePreset(id: unknown, input: unknown): Promise<ActionResult> {
  const presetId = idSchema.parse(id);
  const parsed = presetSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const found = await replacePreset(presetId, parsed.data);
  revalidatePath("/settings");
  return found ? { ok: true, data: null } : { ok: false, fieldErrors: {}, message: "Цього шаблону вже немає." };
}

export async function deletePreset(id: unknown): Promise<ActionResult> {
  await removePreset(idSchema.parse(id));
  revalidatePath("/settings");
  return { ok: true, data: null };
}
