"use server";

import { redirect } from "next/navigation";
import { type PresetItemInput } from "../../../modules/inventory/app/catalog";
import { inventory, parseQuantity } from "../../../modules/inventory/app";
import { orders } from "../../../modules/orders/app";
import { AppError } from "../../../shared/errors";
import { requireSession } from "../../_lib/session";
import { isKind, type Kind } from "./kinds";
import type { PresetRow, RecordFormState, RecordFormValues } from "./record-form";

const FIELD_OF: Record<string, "name" | "threshold" | "items"> = {
  "validation.name": "name",
  "validation.threshold": "threshold",
  "validation.items": "items",
  "validation.quantity": "items",
  "validation.component": "items",
};

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function presetRows(formData: FormData): PresetRow[] {
  try {
    const parsed: unknown = JSON.parse(text(formData, "items") || "[]");
    return Array.isArray(parsed)
      ? parsed.map((r) => ({ componentId: String(r?.componentId ?? ""), quantity: String(r?.quantity ?? "") }))
      : [];
  } catch {
    return [];
  }
}

const toItems = (rows: PresetRow[]): PresetItemInput[] => rows.map((r) => ({ componentId: r.componentId, quantity: parseQuantity(r.quantity) }));

function save(kind: Kind, recordId: string | null, values: RecordFormValues): void {
  const stock = inventory();
  switch (kind) {
    case "components":
      if (recordId) stock.updateComponent(recordId, { name: values.name, lowStockThreshold: values.threshold });
      else stock.createComponent({ name: values.name, lowStockThreshold: values.threshold });
      return;
    case "presets":
      if (recordId) stock.updatePreset(recordId, { name: values.name, items: toItems(values.items) });
      else stock.createPreset({ name: values.name, items: toItems(values.items) });
      return;
    case "stores":
      if (recordId) stock.renameStore(recordId, values.name);
      else stock.createStore({ name: values.name });
      return;
    case "sources":
      if (recordId) orders().renameSource(recordId, values.name);
      else orders().createSource({ name: values.name });
  }
}

/** Create or correct a record. A refusal of the domain stays on the form, beside the field it is about. */
export async function saveRecordAction(kind: string, recordId: string | null, _previous: RecordFormState, formData: FormData): Promise<RecordFormState> {
  await requireSession();
  if (!isKind(kind)) throw new AppError("catalog.not_found", "Запис не знайдено");
  const values: RecordFormValues = { name: text(formData, "name"), threshold: text(formData, "threshold"), items: presetRows(formData) };
  try {
    save(kind, recordId, values);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    const field = FIELD_OF[error.code];
    return { values, ...(field ? { fieldErrors: { [field]: error.message } } : { alert: error.message }) };
  }
  redirect(`/catalogs?tab=${kind}`);
}

/** After a refusal the person lands back on the record with the reason; after success on the list. */
function finish(kind: Kind, id: string, change: () => void): never {
  try {
    change();
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    redirect(`/catalogs/${kind}/${id}?error=${encodeURIComponent(error.message)}`);
  }
  redirect(`/catalogs?tab=${kind}`);
}

export async function archiveRecordAction(kind: string, id: string): Promise<void> {
  await requireSession();
  if (!isKind(kind)) throw new AppError("catalog.not_found", "Запис не знайдено");
  const stock = inventory();
  finish(kind, id, () => {
    switch (kind) {
      case "components":
        return stock.archiveComponent(id);
      case "presets":
        return stock.archivePreset(id);
      case "stores":
        return stock.archiveStore(id);
      case "sources":
        return orders().archiveSource(id);
    }
  });
}

export async function deleteRecordAction(kind: string, id: string): Promise<void> {
  await requireSession();
  if (!isKind(kind)) throw new AppError("catalog.not_found", "Запис не знайдено");
  const stock = inventory();
  finish(kind, id, () => {
    switch (kind) {
      case "components":
        return stock.deleteComponent(id);
      case "presets":
        return stock.deletePreset(id);
      case "stores":
        return stock.deleteStore(id);
      case "sources":
        return orders().deleteSource(id);
    }
  });
}
