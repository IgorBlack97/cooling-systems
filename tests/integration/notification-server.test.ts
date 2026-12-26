import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { afterAll, beforeAll, expect, test } from "vitest";
import { getPool } from "@/shared/db";
import { fakeTelegram } from "./fake-telegram";
import { makeOrder, resetDatabase } from "./fixtures";

// The built application: the server itself has to start the sender and keep it going.
let telegram: Awaited<ReturnType<typeof fakeTelegram>>;
let server: ChildProcess;

beforeAll(async () => {
  if (!existsSync(".next/BUILD_ID")) throw new Error("Run `pnpm build` first");
  await resetDatabase();
  telegram = await fakeTelegram();
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "0"], {
    stdio: "ignore",
    env: {
      ...process.env,
      TELEGRAM_API_URL: telegram.url,
      TELEGRAM_BOT_TOKEN: "123456:test-secret",
      TELEGRAM_CHAT_ID: "-100000",
    },
  });
});
afterAll(async () => {
  server?.kill();
  await telegram?.close();
  await getPool().end();
});

async function until(check: () => boolean) {
  const deadline = Date.now() + 20_000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error("Telegram did not get the request in 20 seconds");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

test("the server sends the card of an order and edits it without anyone opening a page (AC-01, AC-03)", async () => {
  await until(() => telegram.requests.some((request) => request.method === "getChat"));
  const id = await makeOrder();
  await until(() => telegram.requests.some((request) => request.method === "sendMessage"));

  await getPool().query("UPDATE orders SET ttn = 'TEST-2' WHERE id = ?", [id]);
  await until(() => telegram.requests.some((request) => request.method === "editMessageText"));

  expect(telegram.requests.at(-1)!.body).toMatchObject({ text: expect.stringContaining("ТТН: TEST-2") });
}, 60_000);
