import { type CardOrder, listCardOrders } from "@/modules/orders";
import {
  listCards,
  markUnconfirmed,
  recordLost,
  recordRefusal,
  recordSuccess,
  removeUnsentCard,
  settleCard,
} from "../data/cards";
import { getSender } from "../data/sender";
import type { TelegramClient } from "../data/telegram";
import { nextAction } from "../domain/next-action";
import type { Fault } from "../domain/telegram-reply";

// How long a card that Telegram refused waits before the next try.
const REFUSED_PAUSE_MS = 60_000;

// A fault is handed to the loop, which decides how long to wait.
export type StepResult =
  | { kind: "idle" }
  | { kind: "tidied" }
  | { kind: "requested" }
  | { kind: "fault"; fault: Fault };

const secondsSince = (order: CardOrder, now: Date) => Math.round((now.getTime() - order.updatedAt.getTime()) / 1000);

// Brings one card up to date: at most one request to Telegram.
export async function syncStep(
  { client, chatId }: { client: TelegramClient; chatId: string },
  now = new Date(),
): Promise<StepResult> {
  const [orders, cards, sender] = await Promise.all([listCardOrders(), listCards(), getSender()]);
  const action = nextAction(orders, cards, sender.quietUpToOrderId, now);

  if (!action) return { kind: "idle" };
  if (action.kind === "forget" || action.kind === "settle") {
    await (action.kind === "forget" ? removeUnsentCard : settleCard)(action.orderId);
    return { kind: "tidied" };
  }

  const { order, text } = action;
  // Marked before every request: nothing is sent that could not be recorded, and an edit
  // without a reply has to be made again (AC-04).
  await markUnconfirmed(order.id);
  const reply =
    action.kind === "edit" ? await client.edit(action.messageId, text) : await client.send(text, action.silent);

  if (reply.kind === "temporary" || reply.kind === "bad_settings" || reply.kind === "group_unavailable") {
    console.warn(`card of order ${order.id}: ${reply.reason}`);
    return { kind: "fault", fault: reply };
  }

  if (reply.kind === "ok") {
    const messageId = action.kind === "edit" ? action.messageId : reply.messageId!;
    await recordSuccess(order.id, messageId, text, chatId);
    console.log(`card of order ${order.id} ${action.kind}: ${secondsSince(order, now)} s after the change`);
  } else {
    console.warn(`card of order ${order.id}: ${reply.reason}`);
    // A card that Telegram will not edit is lost, whatever the wording (AC-11).
    if (action.kind === "edit") {
      await recordLost(order.id, reply.reason, order.updatedAt, now);
    } else {
      await recordRefusal(order.id, reply.reason, now, new Date(now.getTime() + REFUSED_PAUSE_MS));
    }
  }
  return { kind: "requested" };
}
