"use server";

import { redirect } from "next/navigation";
import { inventory, parseQuantity, parseUnitPriceKop } from "../../../modules/inventory/app";
import { AppError } from "../../../shared/errors";
import type { BatchFormField, BatchFormState } from "../../_components/batch-form";
import { requireSession } from "../../_lib/session";

const FIELD_OF: Record<string, BatchFormField> = {
  "validation.component": "component",
  "validation.quantity": "quantity",
  "validation.unit_price": "unitPrice",
  "validation.purchase_date": "purchaseDate",
  "validation.store": "store",
};

const text = (formData: FormData, key: string) => {
  const v = formData.get(key);
  return typeof v === "string" ? v : undefined;
};

function typedValues(formData: FormData): BatchFormState["values"] {
  return {
    componentId: text(formData, "componentId") ?? "",
    quantity: text(formData, "quantity") ?? "",
    unitPrice: text(formData, "unitPrice") ?? "",
    purchaseDate: text(formData, "purchaseDate") ?? "",
    storeId: text(formData, "storeId") ?? "",
  };
}

/** A validation error belongs next to its field; anything else is a message above the form. */
function toState(error: unknown, formData: FormData): BatchFormState {
  if (!(error instanceof AppError)) throw error;
  const field = FIELD_OF[error.code];
  return { values: typedValues(formData), ...(field ? { fieldErrors: { [field]: error.message } } : { alert: error.message }) };
}

export async function addBatchAction(_previous: BatchFormState, formData: FormData): Promise<BatchFormState> {
  await requireSession();
  try {
    inventory().addBatch({
      componentId: text(formData, "componentId") ?? "",
      storeId: text(formData, "storeId") ?? "",
      purchaseDate: text(formData, "purchaseDate") || undefined,
      quantity: parseQuantity(text(formData, "quantity") ?? ""),
      unitPriceKop: parseUnitPriceKop(text(formData, "unitPrice") ?? ""),
    });
  } catch (error) {
    return toState(error, formData);
  }
  redirect("/stock");
}

/** Price and date are sent only when the form shows them as editable; a used batch refuses them in the domain anyway. */
export async function updateBatchAction(batchId: string, _previous: BatchFormState, formData: FormData): Promise<BatchFormState> {
  await requireSession();
  try {
    const quantity = text(formData, "quantity");
    const unitPrice = text(formData, "unitPrice");
    const purchaseDate = text(formData, "purchaseDate");
    const storeId = text(formData, "storeId");
    inventory().updateBatch(batchId, {
      ...(quantity !== undefined && { initialQuantity: parseQuantity(quantity) }),
      ...(unitPrice !== undefined && { unitPriceKop: parseUnitPriceKop(unitPrice) }),
      ...(purchaseDate !== undefined && { purchaseDate }),
      ...(storeId && { storeId }),
    });
  } catch (error) {
    return toState(error, formData);
  }
  redirect("/stock");
}

export async function deleteBatchAction(batchId: string): Promise<void> {
  await requireSession();
  try {
    inventory().deleteBatch(batchId);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    redirect(`/stock/batches/${batchId}?error=${encodeURIComponent(error.message)}`);
  }
  redirect("/stock");
}
