"use server";

import { orders } from "../../../modules/orders/app";
import { AppError } from "../../../shared/errors";
import { requireSession } from "../../_lib/session";
import type { SettingsFormState } from "./settings-form";

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

/** The domain parses and checks the typed text; its message goes beside the field it is about. */
export async function saveSettingsAction(_previous: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  await requireSession();
  const values = { taxCoeff: text(formData, "taxCoeff"), pricePerGram: text(formData, "pricePerGram") };
  try {
    orders().saveSettings(values);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    if (error.code === "validation.tax_coeff") return { values, fieldErrors: { taxCoeff: error.message } };
    if (error.code === "validation.price_per_gram") return { values, fieldErrors: { pricePerGram: error.message } };
    return { values, alert: error.message };
  }
  return { values, saved: true };
}
