import { listCardOrders } from "@/modules/orders";
import { forgetAllCards, listCards, recordLag } from "../data/cards";
import { getSender, saveQuietBorder, saveSenderState } from "../data/sender";
import { telegramClient } from "../data/telegram";
import { waitingOrderIds } from "../domain/next-action";
import { startup } from "../domain/startup";
import type { Fault, Reply } from "../domain/telegram-reply";
import { syncStep } from "./step";

// Telegram allows a bot 20 messages a minute in one group.
const REQUEST_GAP_MS = 3_000;
const IDLE_MS = 5_000;
const MAX_PAUSE_MS = 60_000;

// Orders up to the newest one get their first cards without sound.
async function quietExisting() {
  await saveQuietBorder((await listCardOrders()).at(-1)?.id ?? 0);
}

// Returns one tick of the sender: it makes at most one request and resolves to
// the pause before the next tick, or to null when there will be none.
export function createSender(token: string, chatId: string): () => Promise<number | null> {
  const client = telegramClient(token, chatId);
  let started = false;
  // False until Telegram confirms the group, and again after it rejects the group or the settings.
  let reachable = false;
  let failures = 0;

  const backoff = () => Math.min(REQUEST_GAP_MS * 2 ** failures++, MAX_PAUSE_MS);

  // Resolves to false when the settings leave nothing to do.
  async function begin() {
    const plan = startup(token, chatId, await getSender());
    // The border moves first: a crash in between only makes the next start repeat all of it.
    if (plan.moveBorder) await quietExisting();
    if (plan.forgetCards) await forgetAllCards();
    await saveSenderState(plan.state, plan.error);
    return Boolean(token && chatId);
  }

  async function faulted(fault: Fault) {
    if (fault.kind !== "temporary") {
      reachable = false;
      await saveSenderState(fault.kind, fault.reason);
      return MAX_PAUSE_MS;
    }
    const [orders, cards] = await Promise.all([listCardOrders(), listCards()]);
    await recordLag(waitingOrderIds(orders, cards), fault.reason, new Date());
    const pause = backoff();
    return fault.retryAfter ? fault.retryAfter * 1000 : pause;
  }

  // Asked at the start, so wrong settings show up even with no card to send.
  async function check() {
    const reply: Reply = await client.getChat();
    if (reply.kind !== "ok") console.warn(`group check: ${reply.reason}`);
    if (reply.kind === "temporary" || reply.kind === "group_unavailable") return faulted(reply);
    if (reply.kind !== "ok") return faulted({ kind: "bad_settings", reason: reply.reason });

    // Settings fixed without a restart, such as the bot added to the group: what was missed is quiet.
    if ((await getSender()).state === "bad_settings") await quietExisting();
    reachable = true;
    failures = 0;
    return REQUEST_GAP_MS;
  }

  async function working() {
    if ((await getSender()).state !== "on") await saveSenderState("on", null);
  }

  return async () => {
    try {
      if (!started) {
        const active = await begin();
        started = true;
        if (!active) return null;
      }
      if (!token || !chatId) return null;
      if (!reachable) return await check();

      const step = await syncStep({ client, chatId });
      if (step.kind === "fault") return await faulted(step.fault);
      if (step.kind === "tidied") return 0;
      await working();
      failures = 0;
      return step.kind === "idle" ? IDLE_MS : REQUEST_GAP_MS;
    } catch (error) {
      // Most likely the database. The sender must never take the CRM down with it.
      console.error("card sender:", error instanceof Error ? error.message : error);
      return backoff();
    }
  };
}
