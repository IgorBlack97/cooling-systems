"use server";

import { redirect } from "next/navigation";
import { type OrderInput, type OrderPreview, orders } from "../../../modules/orders/app";
import { AppError } from "../../../shared/errors";
import { requireSession } from "../../_lib/session";

export type OrderField = "source" | "saleAmount" | "printWeight" | "items";
export type PreviewResult = { preview: OrderPreview } | { error: { code: string; message: string } };
export type CreateResult = { fieldErrors?: Partial<Record<OrderField, string>>; alert?: string };

const FIELD_OF: Record<string, OrderField> = {
  "validation.source": "source",
  "validation.sale_amount": "saleAmount",
  "validation.print_weight": "printWeight",
  "validation.items": "items",
};

/** Live calculation for the form. Reads only; every call checks the session itself (ADR-0001, ADR-0003). */
export async function previewOrderAction(input: OrderInput): Promise<PreviewResult> {
  await requireSession();
  try {
    return { preview: orders().previewOrder(input) };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return { error: { code: error.code, message: error.message } };
  }
}

/** A validation error goes next to its field; anything else (a shortage, a refused pick) stays a form message. */
export async function createOrderAction(input: OrderInput): Promise<CreateResult> {
  await requireSession();
  let orderId: string;
  try {
    orderId = orders().createOrder(input).orderId;
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    const field = FIELD_OF[error.code];
    return field ? { fieldErrors: { [field]: error.message } } : { alert: error.message };
  }
  redirect(`/orders/${orderId}`);
}
