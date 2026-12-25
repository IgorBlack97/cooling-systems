import type { Page } from "playwright";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { getPool } from "@/shared/db";
import { makeOrder, resetDatabase } from "../integration/fixtures";
import { fill, see } from "./actions";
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

// The request never reaches the server, as when the application cannot answer.
async function breakSaving(page: Page, { after = 0 } = {}) {
  let sent = 0;
  await page.route("**/*", (route) =>
    route.request().method() === "POST" && ++sent > after ? route.abort() : route.continue(),
  );
}

test("a fault is explained inside the open confirmation", async () => {
  const page = await app.open(`/orders/${await makeOrder()}`);
  await breakSaving(page);

  await page.getByRole("button", { name: "Видалити" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Видалити" }).click();

  await see(page.getByRole("dialog").getByText("Не вдалося зв'язатися з базою."));
});

// Saving first checks the TTN, then sends the order.
test.each([
  ["checking the TTN", 0],
  ["saving a new order", 1],
])("a fault while %s keeps what was typed", async (_step, after) => {
  const page = await app.open("/orders/new");
  const typed = { "ТТН*": "TEST-1", "Вага, г*": "120", "Ціна продажу, грн*": "1600", "Клієнт": "Test Olena" };
  await breakSaving(page, { after });

  await fill(page, typed);
  await page.getByRole("button", { name: "Зберегти" }).click();

  await see(page.getByText("Не вдалося зв'язатися з базою."));
  for (const [label, value] of Object.entries(typed)) {
    expect(await page.getByLabel(label, { exact: true }).inputValue()).toBe(value);
  }
});
