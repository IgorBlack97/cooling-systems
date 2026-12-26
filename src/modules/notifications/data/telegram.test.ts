import { afterEach, expect, test, vi } from "vitest";
import { telegramClient } from "./telegram";

const TOKEN = "123456:test-secret";
const client = telegramClient(TOKEN, "-100000");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function reply(body: unknown, status = 200) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const sent = (fetch: ReturnType<typeof reply>) => {
  const [url, options] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  return { url, body: JSON.parse(options.body as string) };
};

test("sends plain text to the group, with or without sound", async () => {
  const fetch = reply({ ok: true, result: { message_id: 5 } });

  expect(await client.send("Text", true)).toEqual({ kind: "ok", messageId: 5 });
  expect(sent(fetch)).toEqual({
    url: `https://api.telegram.org/bot${TOKEN}/sendMessage`,
    body: { chat_id: "-100000", text: "Text", disable_notification: true },
  });
});

test("sends the tracking number as a link without a preview", async () => {
  const fetch = reply({ ok: true, result: { message_id: 5 } });

  await client.send("ТТН: 20 4500 0000 0000 (Нова пошта)", true);

  expect(sent(fetch).body).toMatchObject({
    entities: [{ type: "text_link", offset: 5, length: 17, url: "https://novaposhta.ua/tracking/20450000000000" }],
    link_preview_options: { is_disabled: true },
  });
});

test("edits one message of the group", async () => {
  const fetch = reply({ ok: true, result: { message_id: 5 } });

  await client.edit(5, "Text");

  expect(sent(fetch)).toMatchObject({
    url: `https://api.telegram.org/bot${TOKEN}/editMessageText`,
    body: { chat_id: "-100000", message_id: 5, text: "Text" },
  });
});

test("takes another API address only from the environment", async () => {
  vi.stubEnv("TELEGRAM_API_URL", "http://127.0.0.1:1");
  const fetch = reply({ ok: true, result: {} });

  await client.getChat();

  expect(sent(fetch).url).toBe(`http://127.0.0.1:1/bot${TOKEN}/getChat`);
});

test("never repeats the bot token in a reason", async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    throw new TypeError(`fetch failed for ${url}`, { cause: new Error(url) });
  });
  const unreachable = await client.send("Text", false);
  reply({ ok: false, error_code: 400, description: `Bad Request: ${TOKEN} ${"x".repeat(300)}` }, 400);
  const refused = await client.send("Text", false);

  expect(unreachable).toEqual({ kind: "temporary", reason: "немає зв'язку з Telegram" });
  expect(JSON.stringify(refused)).not.toContain("test-secret");
  expect((refused as { reason: string }).reason.length).toBeLessThanOrEqual(255);
});

test("says so when Telegram does not answer in time", async () => {
  vi.stubGlobal("fetch", async () => {
    throw new DOMException("timed out", "TimeoutError");
  });

  expect(await client.getChat()).toEqual({ kind: "temporary", reason: "Telegram не відповів за 10 секунд" });
});
