import { expect, test, type Page } from "@playwright/test";
import { todayKyiv, formatDate } from "../../src/app/_lib/format";
import { PASSWORD } from "./db";

const clean = (s: string) => s.replaceAll("\u00a0", " ");

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Логін").fill("owner");
  await page.getByLabel("Пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
}

/** The "Закуплено" tile of the stock screen as kopecks. */
async function purchasedKop(page: Page): Promise<number> {
  const text = clean(await page.locator("main").innerText());
  const m = /Закуплено\s+([\d ]+),(\d{2}) ₴/.exec(text);
  if (!m) throw new Error(`No purchased total in: ${text.slice(0, 200)}`);
  return Number(m[1].replaceAll(" ", "")) * 100 + Number(m[2]);
}

const fanCard = (page: Page) => page.locator("section", { has: page.getByRole("heading", { name: "Кулер", exact: true }) });

async function openNewBatch(page: Page) {
  await page.goto("/stock");
  await page.getByRole("link", { name: "Додати партію" }).click();
  await expect(page.getByRole("heading", { name: "Партія" })).toBeVisible();
}

async function fillBatch(page: Page, values: { quantity?: string; price?: string }) {
  await page.getByLabel("Компонент").selectOption({ label: "Кулер" });
  if (values.quantity !== undefined) await page.getByLabel("Кількість").fill(values.quantity);
  if (values.price !== undefined) await page.getByLabel("Ціна за шт").fill(values.price);
  await page.getByLabel("Магазин").selectOption({ label: "Prom" });
}

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }) => signIn(page));

test("AC-05 / AC-59 / delete: add 20 × 85 ₴, change the price, cancel and confirm the delete", async ({ page }) => {
  await page.goto("/stock");
  const before = await purchasedKop(page);
  await expect(fanCard(page)).toContainText("Залишок: 10");

  // AC-05: 20 pieces at 85 ₴ add 1 700 ₴ to the purchased total and 20 to the remainder.
  await openNewBatch(page);
  await fillBatch(page, { quantity: "20", price: "85" });
  await expect(page.getByLabel("Дата закупівлі")).toHaveValue(todayKyiv());
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(/\/stock$/);
  expect(await purchasedKop(page)).toBe(before + 170000);
  await expect(fanCard(page)).toContainText("Залишок: 30");

  // AC-59: an unused batch may change its price; the total is recalculated.
  const row = fanCard(page).getByRole("link", { name: formatDate(todayKyiv()) }).locator("visible=true").first();
  await row.click();
  await expect(page.getByLabel("Ціна за шт")).toBeEnabled();
  await page.getByLabel("Ціна за шт").fill("90");
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(/\/stock$/);
  expect(await purchasedKop(page)).toBe(before + 180000);

  // Delete is a step on the screen: cancelling changes nothing, confirming removes the batch.
  await fanCard(page).getByRole("link", { name: formatDate(todayKyiv()) }).locator("visible=true").first().click();
  await page.getByRole("link", { name: "Видалити партію" }).click();
  await expect(page.getByRole("group", { name: "Видалити партію?" })).toBeVisible();
  await page.getByRole("link", { name: "Не видаляти" }).click();
  await page.goto("/stock");
  expect(await purchasedKop(page)).toBe(before + 180000);

  await fanCard(page).getByRole("link", { name: formatDate(todayKyiv()) }).locator("visible=true").first().click();
  await page.getByRole("link", { name: "Видалити партію" }).click();
  await page.getByRole("button", { name: "Видалити партію" }).click();
  await expect(page).toHaveURL(/\/stock$/);
  expect(await purchasedKop(page)).toBe(before);
  await expect(fanCard(page)).toContainText("Залишок: 10");
});

test("AC-06: a wrong quantity or a negative price is blocked with the reason next to the field", async ({ page }) => {
  // Every attempt starts on a freshly opened form: the same message from the previous attempt must not satisfy the check.
  for (const quantity of ["0", "1,5", "abc"]) {
    await openNewBatch(page);
    await fillBatch(page, { quantity, price: "85" });
    await page.getByRole("button", { name: "Зберегти" }).click();
    await expect(page.getByText("Кількість має бути цілим числом більше нуля")).toBeVisible();
    await expect(page).toHaveURL(/\/stock\/batches\/new$/);
  }
  await openNewBatch(page);
  await fillBatch(page, { quantity: "5", price: "-1" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page.getByText("Ціна не може бути від'ємною")).toBeVisible();
  // What was typed is still there after the refusal.
  await expect(page.getByLabel("Кількість")).toHaveValue("5");
  await page.goto("/stock");
  await expect(fanCard(page)).toContainText("Залишок: 10");
});

test("AC-07 / AC-58: a used batch cannot go below what was written off and its price and date are read-only", async ({ page }) => {
  await page.goto("/stock");
  await fanCard(page).getByRole("link", { name: "01.12.2026" }).locator("visible=true").first().click();
  await expect(page.getByText("Партія вже використана в замовленнях")).toBeVisible();
  await expect(page.getByLabel("Ціна за шт")).toBeDisabled();
  await expect(page.getByLabel("Дата закупівлі")).toBeDisabled();
  await expect(page.getByRole("link", { name: "Видалити партію" })).toHaveCount(0);

  // 2 were written off from this batch; a quantity of 1 would make the remainder negative (AC-07).
  await page.getByLabel("Кількість").fill("1");
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "від'ємним" })).toBeVisible();
  await page.goto("/stock");
  await expect(fanCard(page).locator("visible=true").first()).toContainText("01.12.2026");
});

test("AC-60 / exhausted: batches are listed oldest first and an empty batch stays with a badge", async ({ page }) => {
  await page.goto("/stock");
  const card = fanCard(page);
  await expect(card.getByText("вичерпана").locator("visible=true")).toHaveCount(1);
  const text = clean(await card.innerText());
  expect(text.indexOf("01.12.2026")).toBeLessThan(text.indexOf("05.12.2026"));
});

test("the stock screens fit 360 px and 1 280 px without sideways scrolling", async ({ page }) => {
  for (const path of ["/stock", "/stock/batches/new"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow, path).toBe(false);
  }
});
