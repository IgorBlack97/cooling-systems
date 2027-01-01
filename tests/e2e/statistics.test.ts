import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { getPool } from "@/shared/db";
import { makeBatch, makeOrder, makeOrderPart, resetDatabase } from "../integration/fixtures";
import { see } from "./actions";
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

test("the owner goes from the comparison of years to a year by months and to a year without them", async () => {
  const thisYear = new Date().getFullYear();
  await makeOrder({ created_at: "2026-12-01 12:00:00", source: "olx" });
  await makeOrderPart(await makeOrder({ source: "shafa", sale_price: "1700.00" }), await makeBatch());
  const page = await app.open("/orders");

  await page.getByRole("navigation").getByRole("link", { name: "Статистика" }).click();
  await see(page.getByRole("heading", { name: "Роки поруч" }));
  await see(page.getByRole("row").filter({ hasText: "Продано, грн" }).filter({ hasText: /1.700,00.*1.600,00/ }));

  await page.getByRole("link", { name: String(thisYear), exact: true }).click();
  await see(page.getByRole("heading", { name: "Продажі по місяцях" }));
  await see(page.getByRole("row").filter({ hasText: "(триває)" }).filter({ hasText: /1.700,00/ }).first());

  await page.getByRole("link", { name: "2026", exact: true }).click();
  await see(page.getByText("Точних дат замовлень за 2026 рік немає", { exact: false }));
  await see(page.getByRole("row").filter({ hasText: "ОЛХ" }));
  expect(await page.getByRole("heading", { name: "Продажі по місяцях" }).count()).toBe(0);
});

test("the statistics open without any data", async () => {
  const page = await app.open("/statistics");
  await see(page.getByRole("heading", { name: "Роки поруч" }));
  await page.goto(`/statistics?year=${new Date().getFullYear()}`);
  await see(page.getByText("замовлень ще немає", { exact: false }));
});
