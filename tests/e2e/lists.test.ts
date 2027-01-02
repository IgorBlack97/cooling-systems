import type { Locator } from "playwright";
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
  ["a paid shipped order", { status: "shipped", paid_at: new Date() }, ["Відправлене", "Виплачено підряднику"]],
  ["an unpaid finished order", { status: "done" }, ["Виконане", "Не виплачено"]],
  ["a cancelled order", { status: "cancelled" }, ["Скасоване"]],
])("the page of a deleted order shows the state of %s (AC-20)", async (_, order, labels) => {
  const page = await app.open(`/orders/${await makeOrder({ ...order, deleted_at: new Date() })}`);

  for (const label of ["Видалене", ...labels]) await see(page.getByText(label, { exact: true }));
});

test("the menu is at the side of a wide screen and at the bottom of a narrow one", async () => {
  const page = await app.open("/orders");
  const menu = page.getByRole("navigation");

  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await menu.boundingBox()).toMatchObject({ x: 0, y: 0, height: 800 });

  await page.setViewportSize({ width: 390, height: 800 });
  const box = await menu.boundingBox();
  expect(box).toMatchObject({ x: 0, width: 390 });
  expect(box!.y + box!.height).toBe(800);
});

test("a row changes its colour on the way from accepted to paid", async () => {
  await makeOrder({ ttn: "TEST-TONE" });
  const page = await app.open("/orders");
  const row = page.getByRole("row").filter({ hasText: "TEST-TONE" });
  const toned = (tone: string) => waitFor(async () => (await row.getAttribute("class"))!.includes(`bg-tone-${tone} `));

  const choose = async (status: string) => {
    await row.getByRole("combobox").click();
    await page.getByRole("option", { name: status }).click();
  };

  // There is nothing to pay for until the order is shipped.
  await toned("waiting");
  expect(await row.getByRole("checkbox").count()).toBe(0);
  await choose("Відправлене");
  await toned("shipped");
  await see(row.getByRole("checkbox"));
  await choose("Виконане");
  await toned("done");
  await row.getByRole("checkbox").click();
  await toned("paid");
});

test("a click anywhere in a row opens the order, a click near its switches does not", async () => {
  const id = await makeOrder({ ttn: "TEST-ROW" });
  const page = await app.open("/orders");
  const row = page.getByRole("row").filter({ hasText: "TEST-ROW" });

  await row.getByRole("cell").last().click({ position: { x: 3, y: 3 } });
  // A choice in the opened list must not open the order either.
  await row.getByRole("combobox").click();
  await page.getByRole("option", { name: "Виконане" }).click();
  await waitFor(async () => (await row.getByRole("combobox").innerText()) === "Виконане");
  expect(new URL(page.url()).pathname).toBe("/orders");

  await row.getByText("TEST-ROW").click();
  await page.waitForURL(`**/orders/${id}`);
});

test("stock rows are coloured by state and open what can be changed", async () => {
  await makeBatch({ name: "Fresh" });
  const used = await makeBatch({ name: "Used up", quantity: 1, remaining: 0 });
  await makeOrderPart(await makeOrder(), used);
  const page = await app.open("/inventory");
  const row = (name: string) => page.getByRole("row").filter({ hasText: name });

  await expand(page, "Кулери");
  // Used batches stay out of the way until they are asked for.
  await see(row("Fresh"));
  expect(await row("Used up").count()).toBe(0);
  await page.getByRole("button", { name: "Показати використані (1)" }).click();
  expect(await row("Fresh").getAttribute("class")).toContain("bg-tone-waiting ");
  expect(await row("Used up").getAttribute("class")).toContain("bg-tone-done ");

  await row("Fresh").getByText("Test shop").click();
  await see(page.getByRole("dialog").getByLabel("Назва*"));
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await row("Used up").getByText("Test shop").click();
  // The same dialog: what an order took from is locked, except the name and the remaining units.
  const dialog = page.getByRole("dialog");
  await see(dialog.getByLabel("Залишок*"));
  for (const label of ["Назва*", "Залишок*"]) expect(await dialog.getByLabel(label).isEnabled(), label).toBe(true);
  for (const label of ["Вид", "Магазин", "Кількість*", "Загальна ціна, грн", "Ціна за штуку, грн"]) {
    expect(await dialog.getByLabel(label).isDisabled(), label).toBe(true);
  }
});

test("stock sections are closed at first and a saved batch opens its own", async () => {
  await makeBatch({ name: "Cooler 92" });
  const page = await app.open("/inventory");
  const cooler = page.getByRole("row").filter({ hasText: "Cooler 92" });

  await see(page.getByRole("heading", { name: "Подовжувачі — разом 0" }));
  expect(await cooler.count()).toBe(0);

  await page.getByRole("button", { name: "Додати партію" }).first().click();
  // The kind chosen in the dialog decides which section opens.
  await page.getByRole("dialog").getByRole("combobox", { name: "Вид" }).click();
  await page.getByRole("option", { name: "Блок живлення" }).click();
  await fill(page, { "Назва*": "PSU", "Кількість*": "4", "Загальна ціна, грн": "400" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await see(page.getByRole("row").filter({ hasText: "PSU" }));
  expect(await cooler.count()).toBe(0);

  await expand(page, "Кулери");
  await see(cooler);
  await page.getByRole("button", { name: "Кулери — разом" }).click();
  await waitFor(async () => (await cooler.count()) === 0);
});

test("a new batch fits a phone: the fields scroll and the buttons stay in sight", async () => {
  const page = await app.open("/inventory");
  await page.setViewportSize({ width: 375, height: 600 });

  await page.getByRole("button", { name: "Додати першу партію" }).click();
  const dialog = page.getByRole("dialog");
  const saveInView = async () => {
    const box = await dialog.getByRole("button", { name: "Зберегти" }).boundingBox();
    return box !== null && box.x + box.width <= 375 && box.y >= 0 && box.y + box.height <= 600;
  };
  await waitFor(saveInView);
  await fill(page, { "Ціна за штуку, грн": "50" });
  expect(await saveInView()).toBe(true);
});

// The middle of the field is what the owner sees there, not the buttons or the title.
const uncovered = (field: Locator) =>
  field.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });

test("a refused or failed save in a long panel shows why", async () => {
  const page = await app.open("/inventory");
  await page.setViewportSize({ width: 375, height: 600 });
  await page.getByRole("button", { name: "Додати першу партію" }).click();
  const dialog = page.getByRole("dialog");

  await fill(page, { "Кількість*": "5", "Ціна за штуку, грн": "50" });
  await dialog.getByRole("button", { name: "Зберегти" }).click();
  const name = dialog.getByLabel("Назва*");
  await waitFor(() => name.evaluate((element) => element === document.activeElement));
  expect(await uncovered(name)).toBe(true);

  await name.fill("Cooler 92");
  await dialog.getByLabel("Ціна за штуку, грн").focus();
  await page.route("**/*", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await dialog.getByRole("button", { name: "Зберегти" }).click();
  const fault = dialog.getByText("Не вдалося зв'язатися з базою.");
  await see(fault);
  await waitFor(() => uncovered(fault));
});

test("moving through a panel with Tab never hides the field behind the buttons", async () => {
  for (const [width, height] of [[375, 667], [320, 568], [667, 375]]) {
    const page = await app.open("/inventory");
    await page.setViewportSize({ width, height });
    await page.getByRole("button", { name: "Додати першу партію" }).click();
    const dialog = page.getByRole("dialog");

    // The panel slides in first.
    await waitFor(() => uncovered(dialog.getByLabel("Назва*")));
    await dialog.getByLabel("Назва*").focus();
    for (const label of ["Магазин", "Трек-номер", "Кількість*", "Загальна ціна, грн", "Ціна за штуку, грн"]) {
      const field = dialog.getByLabel(label, { exact: true });
      do await page.keyboard.press("Tab");
      while (await page.evaluate(() => document.activeElement?.tagName !== "INPUT"));
      expect(await field.evaluate((element) => element === document.activeElement), label).toBe(true);
      expect(await uncovered(field), `${label} at ${width}x${height}`).toBe(true);
    }
    await page.close();
  }
});

test("a long value in the history does not widen the panel", async () => {
  await makeBatch({ name: "Cooler 92" });
  const page = await app.open("/inventory");
  await page.setViewportSize({ width: 320, height: 568 });
  const dialog = page.getByRole("dialog");
  await expand(page, "Кулери");

  await page.getByRole("button", { name: "Змінити" }).click();
  await fill(page, { "Трек-номер": "W".repeat(100) });
  await dialog.getByRole("button", { name: "Зберегти" }).click();
  await dialog.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Змінити" }).click();
  await see(dialog.getByText("Трек-номери:"));

  const body = dialog.locator("[data-slot=sheet-body]");
  expect(await body.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test("no page scrolls sideways on a phone", async () => {
  await makeBatch({ name: "A cooler with a rather long name from the shop", correction: -2, remaining: 38 });
  const id = await makeOrder({ customer_name: "Test Olena", kit_name: "Kit" });

  for (const path of ["/orders", `/orders/${id}`, "/orders/new", "/inventory", "/settings", "/statistics", "/statistics?year=2026", "/statistics?year=all"]) {
    const page = await app.open(path);
    await page.setViewportSize({ width: 360, height: 740 });
    if (path === "/inventory") await expand(page, "Кулери");
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(360);
    await page.close();
  }
});

test("an unknown order is explained in Ukrainian with a way back", async () => {
  const page = await app.open("/orders/999999");

  await see(page.getByText("Такої сторінки немає."));
  await page.getByRole("link", { name: "До замовлень" }).click();
  await page.waitForURL("**/orders");
});
