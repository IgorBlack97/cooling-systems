import { cardLinks } from "../domain/card-text";
import { classifyReply, type Reply } from "../domain/telegram-reply";

const TIMEOUT_MS = 10_000;
// The size of the `error` columns.
const REASON_LENGTH = 255;

// The request address holds the bot token, so nothing from a thrown error is ever passed on.
export function telegramClient(token: string, chatId: string) {
  async function call(method: string, values: Record<string, unknown>): Promise<Reply> {
    // Overridden only by tests; it is not a setting of the application.
    const api = process.env.TELEGRAM_API_URL ?? "https://api.telegram.org";
    let reply: Reply;
    try {
      const response = await fetch(`${api}/bot${token}/${method}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, ...values }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      reply = classifyReply(response.status, await response.json().catch(() => null));
    } catch (error) {
      const timedOut = error instanceof Error && error.name === "TimeoutError";
      return {
        kind: "temporary",
        reason: timedOut ? "Telegram не відповів за 10 секунд" : "немає зв'язку з Telegram",
      };
    }
    if (reply.kind === "ok") return reply;
    return { ...reply, reason: reply.reason.replaceAll(token, "***").slice(0, REASON_LENGTH) };
  }

  // A preview of the carrier's page would only clutter the group.
  function content(text: string) {
    const entities = cardLinks(text);
    return entities.length ? { text, entities, link_preview_options: { is_disabled: true } } : { text };
  }

  return {
    send: (text: string, silent: boolean) => call("sendMessage", { ...content(text), disable_notification: silent }),
    edit: (messageId: number, text: string) => call("editMessageText", { message_id: messageId, ...content(text) }),
    getChat: () => call("getChat", {}),
  };
}

export type TelegramClient = ReturnType<typeof telegramClient>;
