"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { orders } from "../../../../modules/orders/app";
import { AppError } from "../../../../shared/errors";
import { requireSession } from "../../../_lib/session";

export type ActionResult = { error?: string };
type Delivery = "not_shipped" | "shipped" | "received";

/** Runs one change; a refusal of the domain becomes a message for the screen, anything else is a real failure. */
function attempt(orderId: string, change: () => void): ActionResult {
  try {
    change();
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return { error: error.message };
  }
  revalidatePath(`/orders/${orderId}`);
  return {};
}

export async function setPaymentAction(orderId: string, paid: boolean): Promise<ActionResult> {
  await requireSession();
  return attempt(orderId, () => orders().setPayment(orderId, paid));
}

/** A blank tracking number leaves the saved one alone; the status change never touches payment. */
export async function setDeliveryAction(orderId: string, status: Delivery, trackingNumber: string): Promise<ActionResult> {
  await requireSession();
  const tracking = trackingNumber.trim();
  return attempt(orderId, () => orders().setDelivery(orderId, status, tracking === "" ? undefined : tracking));
}

export async function setLossAction(orderId: string, amount: string): Promise<ActionResult> {
  await requireSession();
  return attempt(orderId, () => orders().setLoss(orderId, amount));
}

/** The confirming step of «зняти оплату» when the payout is already given (AC-54). */
export async function confirmUnpayAction(orderId: string): Promise<void> {
  await requireSession();
  const result = attempt(orderId, () => orders().setPayment(orderId, false));
  redirect(result.error ? `/orders/${orderId}?error=${encodeURIComponent(result.error)}` : `/orders/${orderId}`);
}
