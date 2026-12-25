import type { Page } from "playwright";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { getPool } from "@/shared/db";
import { makeBatch, makeOrder, resetDatabase } from "../integration/fixtures";
import { fill, see, waitFor } from "./actions";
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

const paid = (page: Page) => page.getByRole("checkbox", { name: "Виплачено підряднику" });
const warning = (page: Page) => page.getByText("Комісія більша за націнку");

test("the paid mark waits until changed amounts are saved (AC-13, AC-17)", async () => {
  const page = await app.open(`/orders/${await makeOrder({ status: "shipped" })}`);

  await fill(page, { "Своя сума, грн": "300" });

  await see(page.getByText("Спершу збережіть зміни"));
  expect(await paid(page).isDisabled()).toBe(true);

  await fill(page, { "Своя сума, грн": "" });
  await waitFor(async () => !(await paid(page).isDisabled()));
});

test("an exemption with an emptied rate can still be saved (AC-12)", async () => {
  const id = await makeOrder();
  const page = await app.open(`/orders/${id}`);

  await page.getByRole("button", { name: "Ставки" }).click();
  await fill(page, { "Податок, %": "" });
  await page.getByRole("checkbox", { name: "без податку" }).click();
  await page.getByRole("button", { name: "Зберегти" }).click();

  await page.waitForURL("**/orders");
  await page.goto(`/orders/${id}`);
  await page.getByRole("button", { name: "Ставки" }).click();
  await page.getByRole("checkbox", { name: "без податку" }).click();
  expect(await page.getByLabel("Податок, %").inputValue()).toBe("7");
});

test("warns about a negative amount only once there is a sale price (AC-15)", async () => {
  const page = await app.open("/orders/new");
  await see(page.getByRole("region", { name: "Розрахунок" }));
  expect(await warning(page).count()).toBe(0);

  await fill(page, { "Ціна продажу, грн*": "10" });

  await see(warning(page));
});

test("a chosen batch that disappears does not break the page", async () => {
  const batch = await makeBatch();
  const id = await makeOrder();
  const page = await app.open(`/orders/${id}`);
  await page.getByRole("group", { name: "Кулери" }).getByRole("button", { name: "+ партія" }).click();
  await getPool().query("DELETE FROM batches WHERE id = ?", [batch]);

  // Changing the state refreshes the page with the new list of batches.
  await page.getByRole("combobox", { name: `Стан замовлення ${id}` }).click();
  await page.getByRole("option", { name: "Виконане" }).click();

  await see(page.getByText("Партії вже немає"));
  await page.getByRole("button", { name: "Прибрати партію, якої немає" }).click();
  await waitFor(async () => (await page.getByText("Партії вже немає").count()) === 0);
});

test("extra spending changes the calculation and is shown again after saving (AC-34)", async () => {
  const page = await app.open("/orders/new");

  await fill(page, { "ТТН*": "TEST-34", "Вага, г*": "120", "Ціна продажу, грн*": "1600", "Додаткові витрати, грн": "49,85" });
  await see(page.getByRole("region", { name: "Розрахунок" }).getByText("121,85 грн"));
  await page.getByRole("button", { name: "Зберегти" }).click();
  await page.getByRole("row").filter({ hasText: "TEST-34" }).getByRole("link").first().click();
  await page.waitForURL(/orders\/\d+/);

  expect(await page.getByLabel("Додаткові витрати, грн").inputValue()).toBe("49,85");
});
