import type { Page } from "playwright";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { getPool } from "@/shared/db";
import { makeBatch, resetDatabase } from "../integration/fixtures";
import { type App, startApp } from "./app";
import { fill, see } from "./actions";

// All data is invented.
let app: App;

beforeAll(async () => {
  app = await startApp();
});
beforeEach(resetDatabase);
afterAll(async () => {
  await app.stop();
  await getPool().end();
});

const row = (page: Page, text: string) => page.getByRole("row").filter({ hasText: text });
const value = (page: Page, label: string) => page.getByLabel(label, { exact: true }).inputValue();

test("US-11 owner creates a preset and fills an order from it (AC-30–AC-33)", async () => {
  await makeBatch({ name: "Old coolers", remaining: 2 });
  await makeBatch({ name: "New coolers", remaining: 5 });
  await makeBatch({ kind: "power_supply", name: "PSU", remaining: 1 });
  await makeBatch({ kind: "plug", name: "Plug" });
  await makeBatch({ kind: "extension_cord", name: "Cord" });
  const page = await app.open("/settings");

  await page.getByRole("button", { name: "Додати шаблон" }).click();
  await fill(page, { "Назва*": "Three coolers", "Вага, г*": "120", "Кулери": "3", "Блоки живлення": "1", "Штекери": "2", "Подовжувачі": "1" });
  await page.getByRole("dialog").getByRole("button", { name: "Зберегти" }).click();
  await see(row(page, "Three coolers"));

  await page.goto("/orders/new");
  await page.getByRole("combobox", { name: "Шаблон" }).click();
  await page.getByRole("option", { name: "Three coolers" }).click();
  await see(page.getByLabel("Кількість: New coolers"));
  expect(await value(page, "Назва комплекту")).toBe("Three coolers");
  expect(await value(page, "Вага, г*")).toBe("120");
  expect(await value(page, "Кількість: Old coolers")).toBe("2");
  expect(await value(page, "Кількість: New coolers")).toBe("1");
  expect(await value(page, "Кількість: PSU")).toBe("1");
  expect(await value(page, "Кількість: Plug")).toBe("2");
  expect(await value(page, "Кількість: Cord")).toBe("1");

  await fill(page, { "Комплектів*": "2" });
  await see(page.getByText("Не вистачає на складі: блоки живлення — 1 шт."));
  expect(await value(page, "Вага, г*")).toBe("240");
  expect(await value(page, "Кількість: New coolers")).toBe("4");

  // The owner's own edits stay.
  await fill(page, { "Вага, г*": "250", "Кількість: New coolers": "3" });
  await fill(page, { "Комплектів*": "1" });
  expect(await value(page, "Вага, г*")).toBe("250");
  expect(await value(page, "Кількість: New coolers")).toBe("3");

  await fill(page, { "ТТН*": "TEST-P", "Ціна продажу, грн*": "1600" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await see(row(page, "TEST-P"));
  await page.goto("/inventory");
  await see(page.getByRole("heading", { name: "Кулери — разом 2" }));

  await page.goto("/settings");
  await row(page, "Three coolers").getByRole("button", { name: "Видалити" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Видалити" }).click();
  await see(page.getByText("Шаблонів ще немає."));
});
