"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, fieldErrorsFrom } from "@/shared/lib/validation";
import { updateSettings } from "../data/settings";
import { settingsSchema } from "../domain/settings";

export async function saveSettings(input: unknown): Promise<ActionResult> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: fieldErrorsFrom(parsed.error),
      message: "Налаштування не збережені, перевірте поля.",
    };
  }

  await updateSettings(parsed.data);
  revalidatePath("/settings");
  return { ok: true, data: null };
}
