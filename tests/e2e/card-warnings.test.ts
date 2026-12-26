import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { getPool } from "@/shared/db";
import { makeCard, makeOrder, resetDatabase, setSenderState } from "../integration/fixtures";
import { see, waitFor } from "./actions";
import { type App, startApp } from "./app";

let app: App;

beforeAll(async () => {
  app = await startApp();
});
beforeEach(resetDatabase);
afterAll(async () => {
  await app.stop();
  await getPool().end();
});

const hourAgo = () => new Date(Date.now() - 3_600_000);

test("the list shows every kind of card warning whatever the filters are (AC-10, AC-11, AC-11b)", async () => {
  const lost = await makeOrder();
  await makeCard(lost, { message_id: 1, lost_at: hourAgo() });
  await makeCard(await makeOrder(), { failed_since: hourAgo(), error: "Bad Gateway" });
  await setSenderState({ state: "group_unavailable", error: "Forbidden: bot was kicked" });

  const page = await app.open("/orders?status=done");

  await see(page.getByText("Група Telegram недоступна: Forbidden: bot was kicked"));
  await see(page.getByText("Відстає карток: 1. Причина: Bad Gateway"));
  await see(page.getByText(`Картку замовлення №${lost} втрачено`));
});

test("wrong settings are reported in the list (AC-12)", async () => {
  await setSenderState({ state: "bad_settings", error: "Unauthorized" });

  const page = await app.open("/orders");

  await see(page.getByText("Неправильні налаштування Telegram: Unauthorized"));
});

test("a dismissed warning of a lost card does not come back (AC-11)", async () => {
  await setSenderState({ state: "on" });
  const lost = await makeOrder();
  await makeCard(lost, { message_id: 1, lost_at: hourAgo() });
  const page = await app.open("/orders");
  const warning = page.getByText(`Картку замовлення №${lost} втрачено`);
  await see(warning);

  await page.getByRole("button", { name: "Прибрати" }).click();
  await waitFor(async () => (await warning.count()) === 0);
  await page.reload();
  await see(page.getByRole("heading", { name: "Замовлення" }));

  expect(await warning.count()).toBe(0);
});
