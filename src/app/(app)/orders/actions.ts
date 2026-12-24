"use server";

import { redirect } from "next/navigation";
import { type OrderInput, type OrderMoney, type OrderPreview, orders } from "../../../modules/orders/app";
import { AppError } from "../../../shared/errors";
import { type FormResult, toFormResult } from "../../_lib/order-errors";
import { requireSession } from "../../_lib/session";

export type PreviewResult = { preview: OrderPreview } | { error: { code: string; message: string } };
export type FieldsPreviewResult = { preview: OrderMoney } | { error: { code: string; message: string } };

/**
 * Live calculation for the form. Reads only; every call checks the session itself (ADR-0001, ADR-0003).
 * `editingOrderId` previews an edit of that order: its own pieces count as back on the shelf.
 */
export async function previewOrderAction(input: OrderInput, editingOrderId?: string): Promise<PreviewResult> {
  await requireSession();
  try {
    return { preview: orders().previewOrder(input, { editingOrderId }) };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return { error: { code: error.code, message: error.message } };
  }
}

/** The calculation of an edit after shipping: the stored cost stays, only the sale amount and the tax flag move. */
export async function previewFieldsAction(orderId: string, input: { saleAmount: string; taxExempt: boolean }): Promise<FieldsPreviewResult> {
  await requireSession();
  try {
    return { preview: orders().previewFieldsEdit(orderId, input) };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return { error: { code: error.code, message: error.message } };
  }
}

export async function createOrderAction(input: OrderInput): Promise<FormResult> {
  await requireSession();
  let orderId: string;
  try {
    orderId = orders().createOrder(input).orderId;
  } catch (error) {
    return toFormResult(error);
  }
  redirect(`/orders/${orderId}`);
}
