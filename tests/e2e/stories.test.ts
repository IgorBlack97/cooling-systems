import type { Page } from "playwright";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { getPool } from "@/shared/db";
import { makeBatch, makeOrder, makeOrderPart, resetDatabase } from "../integration/fixtures";
import { type App, startApp } from "./app";
import { expand, fill, see, waitFor } from "./actions";

// One pass through the real interface per user story (test-plan.md). All data is invented.
let app: App;

beforeAll(async () => {
  app = await startApp();
});
beforeEach(resetDatabase);
afterAll(async () => {
  await app.stop();
  await getPool().end();
});

const debt = (page: Page, amount: string, part = "В очікуванні") =>
  see(page.getByRole("button", { name: `${part}: ${amount} грн` }));
const row = (page: Page, text: string) => page.getByRole("row").filter({ hasText: text });

async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option }).click();
}

test("US-01 owner adds a batch and sees it in stock (AC-01)", async () => {
  const page = await app.open("/inventory");

  await page.getByRole("button", { name: "Додати першу партію" }).click();
  await fill(page, { "Назва*": "Cooler 92", "Кількість*": "40", "Загальна ціна, грн": "5213,00" });
  await choose(page, "Стан", "Отримана, на складі");
  await page.getByRole("button", { name: "Зберегти" }).click();

  await see(row(page, "Cooler 92").getByText("130,33"));
  await see(page.getByRole("heading", { name: "Кулери — разом 40" }));
});

test("US-02 owner sees remaining stock after an order (AC-04)", async () => {
  await makeBatch();
  const page = await app.open("/orders/new");

  await fill(page, { "ТТН*": "TEST-2", "Вага, г*": "120", "Ціна продажу, грн*": "1600" });
  await page.getByRole("group", { name: "Кулери" }).getByRole("button", { name: "+ партія" }).click();
  await page.getByLabel("Кількість: Cooler 92").fill("13");
  await page.getByRole("button", { name: "Зберегти" }).click();
  await debt(page, "-378,23");
  await page.goto("/inventory");

  await see(page.getByRole("heading", { name: "Кулери — разом 27" }));
  await expand(page, "Кулери");
  await see(row(page, "Cooler 92").getByText("активна"));
});

test("US-03 owner fixes a wrong batch and corrects its stock (AC-05, AC-28)", async () => {
  await makeBatch();
  const page = await app.open("/inventory");

  await expand(page, "Кулери");
  await page.getByRole("button", { name: "Змінити" }).click();
  await fill(page, { "Назва*": "Cooler 80" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await see(row(page, "Cooler 80"));

  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Змінити" }).click();
  await fill(page, { "Залишок*": "38" });
  await page.getByRole("button", { name: "Зберегти" }).click();

  await see(row(page, "Cooler 80").getByText("виправлено вручну -2"));
});

test("US-03 owner renames a batch that an order took from (AC-06)", async () => {
  const batch = await makeBatch({ remaining: 39 });
  await makeOrderPart(await makeOrder(), batch);
  const page = await app.open("/inventory");

  await expand(page, "Кулери");
  await page.getByRole("button", { name: "Змінити" }).click();
  await fill(page, { "Назва*": "Cooler 80" });
  await page.getByRole("button", { name: "Зберегти" }).click();

  await see(row(page, "Cooler 80").getByText("39"));
});

test("US-03 owner writes a batch off and puts it back (AC-36)", async () => {
  await makeBatch({ remaining: 27 });
  await makeBatch({ name: "Cooler 80", remaining: 6 });
  const page = await app.open("/inventory");

  await expand(page, "Кулери");
  await row(page, "Cooler 80").getByRole("button", { name: "Списати" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Списати" }).click();
  await see(page.getByRole("heading", { name: "Кулери — разом 27" }));
  await page.getByRole("button", { name: "Списані (1)" }).click();
  await see(row(page, "Cooler 80").getByText("списана"));

  const order = await app.open("/orders/new");
  await order.getByRole("group", { name: "Кулери" }).getByRole("button", { name: "+ партія" }).click();
  await see(order.getByLabel("Кількість: Cooler 92"));
  // Nothing else is offered once the only batch in stock is taken.
  expect(await order.getByRole("group", { name: "Кулери" }).getByRole("button", { name: "+ партія" }).count()).toBe(0);

  await row(page, "Cooler 80").getByRole("button", { name: "Повернути" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Повернути" }).click();
  await see(page.getByRole("heading", { name: "Кулери — разом 33" }));
  expect(await page.getByRole("button", { name: "Списані" }).count()).toBe(0);
});

test("US-01 owner adds an ordered batch and receives it (AC-38, AC-39, AC-40)", async () => {
  await makeBatch({ quantity: 10, remaining: 10, price_mode: "unit", price_amount: "100.00" });
  const page = await app.open("/inventory");
  const tile = (label: string, value: string) => see(page.locator("dl > div").filter({ hasText: label }).filter({ hasText: value }));

  await page.getByRole("button", { name: "Додати партію" }).first().click();
  await fill(page, { "Назва*": "Cooler China", "Кількість*": "20", "Ціна за штуку, грн": "50" });
  // On the way is what a new batch is at first.
  await fill(page, { "Трек-номер": "20450000000000" });
  await page.getByRole("button", { name: "Ще трек-номер" }).click();
  await fill(page, { "Трек-номер 2": "LP00123456789012" });
  await page.getByRole("button", { name: "Зберегти" }).click();

  await see(page.getByRole("heading", { name: "Кулери — разом 10 в дорозі 20" }));
  await see(row(page, "Cooler China").getByText("в дорозі"));
  const parcel = (number: string) => row(page, "Cooler China").getByRole("link", { name: number }).getAttribute("href");
  expect(await parcel("20 4500 0000 0000")).toBe("https://novaposhta.ua/tracking/20450000000000");
  expect(await parcel("LP00123456789012")).toBe("https://t.17track.net/en#nums=LP00123456789012");
  await tile("На складі", "1000,00 грн");
  await tile("В дорозі", "1000,00 грн");
  await tile("Разом", "2000,00 грн");

  await row(page, "Cooler China").getByRole("button", { name: "Отримано" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Отримано" }).click();
  await see(page.getByRole("heading", { name: "Кулери — разом 30" }));
  await see(row(page, "Cooler China").getByText("активна"));
  await tile("На складі", "2000,00 грн");
  await tile("В дорозі", "0,00 грн");
});

test("US-03 owner sees in a batch which order took from it and opens that order (AC-37)", async () => {
  await makeBatch();
  const page = await app.open("/orders/new");
  await fill(page, { "ТТН*": "TEST-37", "Вага, г*": "120", "Ціна продажу, грн*": "1600" });
  await page.getByRole("group", { name: "Кулери" }).getByRole("button", { name: "+ партія" }).click();
  await page.getByLabel("Кількість: Cooler 92").fill("3");
  await page.getByRole("button", { name: "Зберегти" }).click();
  await page.waitForURL("**/orders");
  await page.goto("/inventory");

  await expand(page, "Кулери");
  await row(page, "Cooler 92").getByText("Test shop").click();
  await see(page.getByRole("dialog").getByText("Взято на замовлення: 3 шт."));
  await page.getByRole("dialog").getByRole("link", { name: "Замовлення №" }).click();

  await see(page.getByRole("heading", { name: "Замовлення №" }));
  expect(await page.getByLabel("ТТН*").inputValue()).toBe("TEST-37");
});

test("US-04 owner creates an order and sees the calculation (AC-07)", async () => {
  const cooler = { quantity: 10, remaining: 10, price_mode: "unit" };
  await makeBatch({ ...cooler, price_amount: "130.00" });
  await makeBatch({ ...cooler, kind: "control_board", name: "Board", price_amount: "180.00" });
  await makeBatch({ ...cooler, kind: "power_supply", name: "PSU", price_amount: "150.00" });
  const page = await app.open("/orders/new");

  await fill(page, { "ТТН*": "TEST-4", "Вага, г*": "120", "Ціна продажу, грн*": "1600" });
  for (const kind of ["Кулери", "Плати керування", "Блоки живлення"]) {
    await page.getByRole("group", { name: kind }).getByRole("button", { name: "+ партія" }).click();
  }
  await page.getByLabel("Кількість: Cooler 92").fill("3");
  const panel = page.getByRole("region", { name: "Розрахунок" });
  for (const amount of ["792,00 грн", "1488,00 грн", "696,00 грн", "596,00 грн"]) {
    await see(panel.getByText(amount));
  }
  await page.getByRole("button", { name: "Зберегти" }).click();

  for (const amount of ["792,00", "1488,00", "696,00", "596,00"]) {
    await see(row(page, "TEST-4").getByRole("cell", { name: amount, exact: true }));
  }
});

test("US-05 owner overrides the contractor amount (AC-13)", async () => {
  const id = await makeOrder();
  const page = await app.open(`/orders/${id}`);

  await fill(page, { "Своя сума, грн": "300" });
  await see(page.getByText("вручну", { exact: true }));
  await see(page.getByText("Автоматична: 1316,00 грн"));
  await page.getByRole("button", { name: "Зберегти" }).click();

  await debt(page, "300,00");
});

test("US-06 owner marks an order done and edits it (AC-16)", async () => {
  const id = await makeOrder();
  const page = await app.open(`/orders/${id}`);

  await choose(page, `Стан замовлення ${id}`, "Виконане");
  await waitFor(async () => (await page.getByRole("combobox", { name: `Стан замовлення ${id}` }).innerText()) === "Виконане");
  await fill(page, { "Клієнт": "Test Olena" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await see(row(page, "Test Olena").getByText("Виконане"));
  await page.goto(`/orders/${id}`);

  expect(await page.getByLabel("Клієнт").inputValue()).toBe("Test Olena");
});

test("US-07 owner cancels one order and deletes another (AC-18, AC-20)", async () => {
  const cancelled = await makeOrder({ ttn: "TEST-CANCEL" });
  const deleted = await makeOrder({ ttn: "TEST-DELETE" });

  let page = await app.open(`/orders/${cancelled}`);
  await page.getByRole("button", { name: "Скасувати" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Скасувати" }).click();
  await see(row(page, "TEST-CANCEL").getByText("Скасоване"));
  expect(await row(page, "TEST-CANCEL").getAttribute("class")).toContain("bg-tone-cancelled ");
  // The sale price, cost, amount after tax, margin and the contractor's amount.
  expect(await row(page, "TEST-CANCEL").getByRole("cell", { name: "0,00", exact: true }).count()).toBe(5);

  page = await app.open(`/orders/${deleted}`);
  await page.getByRole("button", { name: "Видалити" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Видалити" }).click();
  await see(row(page, "TEST-CANCEL"));
  expect(await row(page, "TEST-DELETE").count()).toBe(0);
  await page.getByRole("checkbox", { name: "Видалені" }).click();

  await see(row(page, "TEST-DELETE"));
});

test("US-08 owner marks an order paid and sees the debt drop (AC-21)", async () => {
  const first = await makeOrder({ status: "shipped" });
  await makeOrder({ contractor_auto_amount: "300.00" });
  await makeOrder({ contractor_auto_amount: "-40.00" });
  const page = await app.open("/orders");

  await debt(page, "856,00");
  await page.getByRole("checkbox", { name: `Виплачено за замовлення ${first}` }).click();

  await debt(page, "260,00");
});

test("US-09 owner changes rates and opens a new and an old order (AC-22)", async () => {
  const id = await makeOrder();
  const page = await app.open("/settings");

  await fill(page, { "Податок, %": "10" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await see(page.getByText("Збережено."));

  await page.goto("/orders/new");
  expect(await page.getByLabel("Податок, %").inputValue()).toBe("10");
  await page.goto(`/orders/${id}`);
  expect(await page.getByLabel("Податок, %").inputValue()).toBe("7");
});

test("US-10 owner finds an order and sees the empty message (AC-24)", async () => {
  await makeOrder({ ttn: "2045-AAA" });
  await makeOrder({ ttn: "2045-BBB" });
  const page = await app.open("/orders");
  const search = page.getByLabel("Пошук: ТТН або ім'я");

  await search.fill("aaa");
  await waitFor(async () => (await row(page, "2045-BBB").count()) === 0);
  await see(row(page, "2045-AAA"));
  await search.fill("nothing");

  await see(page.getByText("Нічого не знайдено."));
});

test("a repeated TTN is saved only after the owner confirms it (AC-11)", async () => {
  const existing = await makeOrder({ ttn: "TEST-11", status: "done" });
  const page = await app.open("/orders/new");
  const count = async () => (await getPool().query("SELECT id FROM orders"))[0] as unknown[];

  await fill(page, { "ТТН*": "TEST-11", "Вага, г*": "1", "Ціна продажу, грн*": "1600" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await see(page.getByRole("dialog").getByText(`Замовлення №${existing}, стан «виконане».`));
  await page.getByRole("dialog").getByRole("button", { name: "Назад" }).click();
  expect(await count()).toHaveLength(1);
  await page.getByRole("button", { name: "Зберегти" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Зберегти все одно" }).click();

  await waitFor(async () => (await count()).length === 2);
});

test("changing a TTN to a repeated one also needs a confirmation (AC-11)", async () => {
  const existing = await makeOrder({ ttn: "TEST-11" });
  const id = await makeOrder({ ttn: "TEST-12" });
  const page = await app.open(`/orders/${id}`);
  const ttn = async () => {
    const [rows] = await getPool().query("SELECT ttn FROM orders WHERE id = ?", [id]);
    return (rows as { ttn: string }[])[0].ttn;
  };

  await fill(page, { "ТТН*": "TEST-11" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await see(page.getByRole("dialog").getByText(`Замовлення №${existing}, стан «прийняте».`));
  expect(await ttn()).toBe("TEST-12");
  await page.getByRole("dialog").getByRole("button", { name: "Зберегти все одно" }).click();

  await waitFor(async () => (await ttn()) === "TEST-11");
});

test.each(["new", "existing"])("wrong fields of the %s order come before a repeated TTN (AC-09, AC-11)", async (kind) => {
  await makeOrder({ ttn: "TEST-11" });
  const page = await app.open(kind === "new" ? "/orders/new" : `/orders/${await makeOrder({ ttn: "TEST-12" })}`);
  const dialog = page.getByRole("dialog");

  await fill(page, { "ТТН*": "TEST-11", "Вага, г*": "", "Ціна продажу, грн*": "1600" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await see(page.getByText("Вкажіть вагу — число від 0"));
  expect(await dialog.count()).toBe(0);

  await fill(page, { "Вага, г*": "120" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await dialog.getByRole("button", { name: "Зберегти все одно" }).click();
  await page.waitForURL("**/orders");
});

test("a script in a name or a comment is shown as text", async () => {
  const text = "<script>window.hacked = true</script>";
  const id = await makeOrder({ customer_name: text, comment: text });
  const page = await app.open("/orders");

  await see(row(page, text));
  await page.goto(`/orders/${id}`);

  expect(await page.getByLabel("Коментар").inputValue()).toBe(text);
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
});
