"use server";

import { revalidatePath } from "next/cache";
import { orders } from "../../../modules/orders/app";
import { payouts } from "../../../modules/payouts/app";
import { AppError } from "../../../shared/errors";
import { requireSession } from "../../_lib/session";

export type ActionResult = { error?: string };

/** Runs one change; a refusal of the domain becomes a message for the screen, anything else is a real failure. */
function attempt(change: () => void): ActionResult {
  try {
    change();
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return { error: error.message };
  }
  revalidatePath("/payouts");
  return {};
}

/** `payouts` does not read orders, so the order's facts are handed in from here. */
export async function markGivenAction(orderId: string): Promise<ActionResult> {
  await requireSession();
  return attempt(() => {
    const order = orders().getOrder(orderId);
    payouts().markGiven({ orderId, payoutKop: order.payoutKop, paid: order.paymentStatus === "paid", cancelled: order.cancelled });
  });
}

export async function unmarkGivenAction(orderId: string): Promise<ActionResult> {
  await requireSession();
  return attempt(() => {
    const order = orders().getOrder(orderId);
    payouts().unmarkGiven({ orderId, payoutKop: order.payoutKop, paid: order.paymentStatus === "paid", cancelled: order.cancelled });
  });
}
