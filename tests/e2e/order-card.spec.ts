import { expect, test, type Page } from "@playwright/test";
import { cancelOrdersMadeByTests } from "./cleanup";
import { PASSWORD } from "./db";
import { makeOrder } from "./fixtures";

const clean = (s: string) => s.replaceAll("\u00a0", " ");
const main = (page: Page) => page.locator("main");
const card = (page: Page, title: string) => page.locator("section", { has: page.getByRole("heading", { name: title, exact: true }) });
const statuses = (page: Page) => card(page, "Статуси");
const formAlert = (page: Page) => main(page).getByRole("alert").filter({ hasNotText: /^$/ });

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Логін").fill("owner");
  await page.getByLabel("Пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
}

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }) => signIn(page));
test.afterEach(() => {
  cancelOrdersMadeByTests();
});

test("AC-20: shipping a cash-on-delivery order saves the tracking number and leaves the payment unpaid", async ({ page }) => {
  await page.goto(`/orders/${makeOrder()}`);
  await expect(statuses(page)).toContainText("не оплачено");
  await page.getByLabel("ТТН").fill("NP-20450001");
  await page.getByRole("button", { name: "Відмітити відправлено" }).click();
  await expect(statuses(page).locator('[data-status="shipped"]')).toBeVisible();
  await expect(statuses(page).locator('[data-status="unpaid"]')).toBeVisible();
  await expect(card(page, "Деталі")).toContainText("NP-20450001");

  await page.getByRole("button", { name: "Відмітити оплачено" }).click();
  await expect(statuses(page).locator('[data-status="paid"]')).toBeVisible();
});

test("AC-24: «отримано» before «відправлено» is refused with the reason and nothing changes", async ({ page }) => {
  await page.goto(`/orders/${makeOrder()}`);
  await page.getByRole("button", { name: "Відмітити отримано" }).click();
  await expect(formAlert(page).filter({ hasText: "Спершу замовлення має бути відправлене" })).toBeVisible();
  await expect(statuses(page).locator('[data-status="not_shipped"]')).toBeVisible();
});

test("AC-72: shipped and then received without any tracking number is accepted", async ({ page }) => {
  await page.goto(`/orders/${makeOrder()}`);
  await page.getByRole("button", { name: "Відмітити відправлено" }).click();
  await expect(statuses(page).locator('[data-status="shipped"]')).toBeVisible();
  await page.getByRole("button", { name: "Відмітити отримано" }).click();
  await expect(statuses(page).locator('[data-status="received"]')).toBeVisible();
  await expect(formAlert(page)).toHaveCount(0);
  await expect(card(page, "Деталі")).toContainText("ТТН—");
});

test("AC-56: a received order keeps its «відправлено» and «оплачено» marks and says why", async ({ page }) => {
  await page.goto(`/orders/${makeOrder({ payment: "paid", delivery: "received" })}`);
  await page.getByRole("button", { name: "Зняти відправлено" }).click();
  await expect(formAlert(page).filter({ hasText: "не знімаються" })).toBeVisible();
  await page.getByRole("button", { name: "Зняти оплату" }).click();
  await expect(formAlert(page).filter({ hasText: "не знімаються" })).toBeVisible();
  await expect(statuses(page).locator('[data-status="received"]')).toBeVisible();
  await expect(statuses(page).locator('[data-status="paid"]')).toBeVisible();
});

test("AC-54: unmarking «оплачено» after the payout was given asks first; cancelling the question changes nothing", async ({ page }) => {
  const id = makeOrder({ payment: "paid", delivery: "shipped", given: true });
  await page.goto(`/orders/${id}`);
  await page.getByRole("link", { name: "Зняти оплату" }).click();
  const panel = page.getByRole("group", { name: "Зняти оплату?" });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("165,00 ₴");
  await expect(panel).toContainText("балансі Батька");

  await panel.getByRole("link", { name: "Не знімати" }).click();
  await expect(page.getByRole("group", { name: "Зняти оплату?" })).toHaveCount(0);
  await expect(statuses(page).locator('[data-status="paid"]')).toBeVisible();

  await page.getByRole("link", { name: "Зняти оплату" }).click();
  await page.getByRole("button", { name: "Так, зняти оплату" }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${id}$`));
  await expect(statuses(page).locator('[data-status="unpaid"]')).toBeVisible();
});

test("AC-33: the loss of a cancelled order is saved, changed later, and the order shows zero profit and payout", async ({ page }) => {
  await page.goto(`/orders/${makeOrder({ cancelled: true })}`);
  await expect(main(page).locator('[data-status="cancelled"]')).toBeVisible(); // the badge sits in the header, beside the number
  await expect(main(page)).toContainText("Компоненти повернено на склад");
  await expect(card(page, "Гроші")).toContainText(/Чистий прибуток\s*0,00/);
  await expect(card(page, "Гроші")).toContainText(/Виплата\s*0,00/);
  await expect(page.getByRole("button", { name: "Відмітити оплачено" })).toHaveCount(0);

  await page.getByLabel("Збиток").fill("150");
  await page.getByRole("button", { name: "Зберегти збиток" }).click();
  await expect.poll(async () => clean(await card(page, "Гроші").innerText())).toMatch(/Збиток\s*150,00 ₴/);
  await page.getByLabel("Збиток").fill("200,50");
  await page.getByRole("button", { name: "Зберегти збиток" }).click();
  await expect.poll(async () => clean(await card(page, "Гроші").innerText())).toMatch(/Збиток\s*200,50 ₴/);
  await page.reload();
  await expect(page.getByLabel("Збиток")).toHaveValue("200,50");
});

test("a live order shows no loss field", async ({ page }) => {
  await page.goto(`/orders/${makeOrder()}`);
  await expect(page.getByLabel("Збиток")).toHaveCount(0);
  await expect(card(page, "Склад комплекту")).toContainText("Контролер × 1");
  await expect(card(page, "Склад комплекту")).toContainText("партія");
});

test("AC-52: an imported order shows its amounts without a kit, and its statuses can still be changed", async ({ page }) => {
  await page.goto("/orders");
  await page.locator("main").getByText("#5", { exact: true }).locator("visible=true").first().click();
  await expect(page.getByRole("heading", { name: "#5" })).toBeVisible();
  await expect(main(page)).toContainText("Перенесене замовлення");
  await expect(page.getByRole("heading", { name: "Склад комплекту" })).toHaveCount(0);

  await page.getByRole("button", { name: "Відмітити відправлено" }).click();
  await expect(statuses(page).locator('[data-status="shipped"]')).toBeVisible();
  await page.getByRole("button", { name: "Відмітити оплачено" }).click();
  await expect(statuses(page).locator('[data-status="paid"]')).toBeVisible();
  // Put it back for the next project.
  await page.getByRole("button", { name: "Зняти оплату" }).click();
  await page.getByRole("button", { name: "Зняти відправлено" }).click();
  await expect(statuses(page).locator('[data-status="unpaid"]')).toBeVisible();
  await expect(statuses(page).locator('[data-status="not_shipped"]')).toBeVisible();
});

test("an unknown order id shows not found, and the card fits the screen", async ({ page }) => {
  // The page streams behind the loading state, so the status line is already 200; what matters is that no card appears.
  await page.goto("/orders/00000000-0000-7000-8000-000000000000");
  await expect(page.getByText("404").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /^#\d+$/ })).toHaveCount(0);
  await page.goto(`/orders/${makeOrder()}`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});
