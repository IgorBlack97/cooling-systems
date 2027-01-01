import type { Page } from "playwright";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { getPool } from "@/shared/db";
import { makeBatch, makeOrder, makeOrderPart, resetDatabase } from "../integration/fixtures";
import { expand, fill, see, waitFor } from "./actions";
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

const row = (page: Page, text: string) => page.getByRole("row").filter({ hasText: text });
const save = (page: Page) => page.getByRole("button", { name: "Зберегти" }).click();
const leaving = (page: Page) => page.getByRole("dialog", { name: "Вийти без збереження?" });
const PHONE = { width: 390, height: 844 };

test("the list keeps its filters after an order is saved or left", async () => {
  await makeOrder({ ttn: "TEST-A" });
  await makeOrder({ ttn: "TEST-B", status: "done" });
  const page = await app.open("/orders?q=test&status=done");

  await row(page, "TEST-B").getByRole("cell").nth(1).click();
  await page.getByRole("link", { name: "← Назад" }).click();
  await page.waitForURL("**/orders?q=test&status=done");

  await row(page, "TEST-B").getByRole("cell").nth(1).click();
  await fill(page, { "Клієнт": "Test Olena" });
  await save(page);
  await page.waitForURL("**/orders?q=test&status=done");
  await see(page.getByRole("status").getByText("Замовлення збережене"));
  await see(row(page, "Test Olena"));
});

test("the page of an order offers the paid mark once it is shipped", async () => {
  const id = await makeOrder();
  const page = await app.open(`/orders/${id}`);
  const mark = page.getByRole("checkbox", { name: "Виплачено підряднику" });
  await see(page.getByRole("combobox", { name: `Стан замовлення ${id}` }));
  expect(await mark.count()).toBe(0);

  await page.getByRole("combobox", { name: `Стан замовлення ${id}` }).click();
  await page.getByRole("option", { name: "Відправлене" }).click();

  await see(mark);
});

test("typed changes are not lost without a question", async () => {
  await makeOrder({ ttn: "TEST-A" });
  const page = await app.open("/orders");
  await row(page, "TEST-A").getByRole("link").click();
  await page.waitForURL(/orders\/\d+$/);
  await fill(page, { "Клієнт": "Test Olena" });

  // A link of the menu.
  await page.getByRole("navigation").getByRole("link", { name: "Склад" }).click();
  await leaving(page).getByRole("button", { name: "Залишитися" }).click();
  await leaving(page).waitFor({ state: "hidden" });
  expect(await page.getByLabel("Клієнт").inputValue()).toBe("Test Olena");

  // The Back button of the browser.
  await page.evaluate(() => window.history.back());
  await see(leaving(page));
  expect(new URL(page.url()).pathname).toMatch(/orders\/\d+$/);
  await leaving(page).getByRole("button", { name: "Вийти" }).click();
  await page.waitForURL("**/orders");
  await see(row(page, "TEST-A"));
});

test("an untouched order is left without a question", async () => {
  const page = await app.open(`/orders/${await makeOrder()}`);

  await page.getByRole("navigation").getByRole("link", { name: "Склад" }).click();

  await page.waitForURL("**/inventory");
});

test("the colours and the debt filter the list", async () => {
  await makeOrder({ ttn: "TEST-WAIT" });
  await makeOrder({ ttn: "TEST-DONE", status: "done" });
  await makeOrder({ ttn: "TEST-PAID", status: "done", paid_at: new Date() });
  const page = await app.open("/orders");
  const shown = async (...expected: string[]) => {
    for (const ttn of expected) await see(row(page, ttn));
    // One more row is the header.
    await waitFor(async () => (await page.getByRole("row").count()) === expected.length + 1);
  };

  await page.getByRole("button", { name: "Виконане 1", exact: true }).click();
  await shown("TEST-DONE");
  await page.getByRole("button", { name: "Виконане й виплачене 1" }).click();
  await shown("TEST-PAID");
  await page.getByRole("button", { name: "Виконане й виплачене 1" }).click();
  await shown("TEST-WAIT", "TEST-DONE", "TEST-PAID");
  await page.getByRole("button", { name: "Активний:" }).click();
  await shown("TEST-DONE");
  await page.getByRole("button", { name: "В очікуванні:" }).click();
  await shown("TEST-WAIT");
});

test("on a phone the save button is always in sight and leads to the mistake", async () => {
  const page = await app.open("/orders/new");
  await page.setViewportSize(PHONE);
  const button = page.getByRole("button", { name: "Зберегти" });

  const box = (await button.boundingBox())!;
  const menu = (await page.getByRole("navigation").boundingBox())!;
  expect(box.y + box.height).toBeLessThan(menu.y);

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await button.click();
  await see(page.getByText("Вкажіть ТТН"));
  await waitFor(() => page.getByLabel("ТТН*").evaluate((input) => input === document.activeElement));
});

test("a mistake in the folded rates unfolds them", async () => {
  const page = await app.open(`/orders/${await makeOrder()}`);
  const rate = page.getByLabel("Податок, %");
  expect(await rate.isVisible()).toBe(false);

  await page.getByRole("button", { name: "Ставки" }).click();
  await rate.fill("200");
  await page.getByRole("button", { name: "Ставки" }).click();
  await save(page);

  await see(page.getByText("Податок — від 0 до 100%"));
  expect(await rate.isVisible()).toBe(true);
});

test("a duplicate keeps the kit and its parts but not the customer", async () => {
  const batch = await makeBatch({ remaining: 2 });
  const id = await makeOrder({ ttn: "TEST-A", kit_name: "Kit", customer_name: "Test Olena" });
  await makeOrderPart(id, batch, { quantity: 3 });
  const page = await app.open(`/orders/${id}`);

  await page.getByRole("link", { name: "Дублювати" }).click();
  await see(page.getByRole("heading", { name: "Нове замовлення" }));

  expect(await page.getByLabel("Назва комплекту").inputValue()).toBe("Kit");
  expect(await page.getByLabel("ТТН*").inputValue()).toBe("");
  expect(await page.getByLabel("Клієнт").inputValue()).toBe("");
  expect(await page.getByLabel("Кількість: Cooler 92").inputValue()).toBe("2");
  await see(page.getByText("Не вистачає на складі: кулери — 1 шт."));
});

test("a TTN is copied without opening the order, and a phone can be called", async () => {
  const id = await makeOrder({ ttn: "TEST-COPY", phone: "+380 (00) 000-00-00" });
  const page = await app.open("/orders");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);

  await page.getByRole("button", { name: "Скопіювати ТТН TEST-COPY" }).click();
  await see(page.getByText("Скопійовано"));
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("TEST-COPY");
  expect(new URL(page.url()).pathname).toBe("/orders");

  await page.goto(`/orders/${id}`);
  expect(await page.getByRole("link", { name: "Подзвонити" }).getAttribute("href")).toBe("tel:+380000000000");
});

test("a tracking number leads to its carrier and leaves the list open", async () => {
  await makeOrder({ ttn: "20450000000000" });
  await makeOrder({ ttn: "TEST-PLAIN" });
  const page = await app.open("/orders");
  // The carrier itself is never asked.
  await page.context().route("https://novaposhta.ua/**", (route) => route.fulfill({ body: "carrier" }));
  const link = page.getByRole("link", { name: "20 4500 0000 0000" });
  await see(link);
  await see(page.getByText("Нова пошта"));
  expect(await page.getByRole("link", { name: "TEST-PLAIN" }).count()).toBe(0);

  const [carrier] = await Promise.all([page.waitForEvent("popup"), link.click()]);

  await carrier.waitForURL("https://novaposhta.ua/tracking/20450000000000");
  expect(new URL(page.url()).pathname).toBe("/orders");
});

test("a long list keeps its header in sight and its place after an order is viewed", async () => {
  for (let index = 0; index < 40; index++) await makeOrder({ ttn: `TEST-${index}-` });
  const page = await app.open("/orders");
  const header = page.getByRole("columnheader", { name: "ТТН" });

  await row(page, "TEST-3-").scrollIntoViewIfNeeded();
  expect(await header.evaluate((cell) => cell.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
  const place = () => page.locator("[data-slot=table-container]").evaluate((box) => box.scrollTop);
  const before = await place();
  expect(before).toBeGreaterThan(0);

  await row(page, "TEST-3-").getByRole("cell").nth(1).click();
  await page.getByRole("link", { name: "← Назад" }).click();
  await see(row(page, "TEST-3-"));
  expect(await place()).toBe(before);
});

test("a kind that runs out is marked, and a taken batch leads to its correction", async () => {
  const batch = await makeBatch({ remaining: 4 });
  await makeOrderPart(await makeOrder(), batch);
  const page = await app.open("/inventory");

  await see(page.getByRole("heading", { name: "Кулери — разом 4" }).getByText("закінчуються"));
  await expand(page, "Кулери");
  await page.getByRole("button", { name: "Видалити" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Виправити залишок" }).click();
  await fill(page, { "Новий залишок*": "0" });
  await save(page);

  await see(page.getByRole("status").getByText("Залишок збережений"));
  await see(page.getByRole("heading", { name: "Кулери — разом 0" }).getByText("закінчились"));
  await see(page.getByText("Активних партій немає"));
});

test("the chosen theme stays after a reload", async () => {
  const page = await app.open("/settings");
  const dark = () => page.evaluate(() => document.documentElement.classList.contains("dark"));
  expect(await dark()).toBe(false);

  await page.getByRole("combobox", { name: "Тема" }).click();
  await page.getByRole("option", { name: "Темна" }).click();
  await waitFor(dark);
  await page.reload();
  expect(await dark()).toBe(true);
  await waitFor(async () => (await page.getByRole("combobox", { name: "Тема" }).innerText()) === "Темна");
});
