import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { getPool } from "@/shared/db";
import { makeOrder, resetDatabase } from "../integration/fixtures";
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

test("the filter inputs follow the address after a click in the navigation (AC-24)", async () => {
  await makeOrder({ ttn: "2045-AAA" });
  const page = await app.open("/orders");
  const search = page.getByLabel("Пошук: ТТН або ім'я");
  await search.pressSequentially("nothing", { delay: 30 });
  await see(page.getByText("Нічого не знайдено."));
  expect(await search.inputValue()).toBe("nothing");

  await page.getByRole("navigation").getByRole("link", { name: "Замовлення" }).click();

  await see(page.getByRole("row").filter({ hasText: "2045-AAA" }));
  await waitFor(async () => (await search.inputValue()) === "");
});

test.each([
  ["a paid order in progress", { paid_at: new Date() }, ["В роботі", "Виплачено підряднику"]],
  ["an unpaid finished order", { status: "done" }, ["Виконане", "Не виплачено"]],
  ["a cancelled order", { status: "cancelled" }, ["Скасоване"]],
])("the page of a deleted order shows the state of %s (AC-20)", async (_, order, labels) => {
  const page = await app.open(`/orders/${await makeOrder({ ...order, deleted_at: new Date() })}`);

  for (const label of ["Видалене", ...labels]) await see(page.getByText(label, { exact: true }));
});

test("an unknown order is explained in Ukrainian with a way back", async () => {
  const page = await app.open("/orders/999999");

  await see(page.getByText("Такої сторінки немає."));
  await page.getByRole("link", { name: "До замовлень" }).click();
  await page.waitForURL("**/orders");
});
