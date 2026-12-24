import { expect, test, type Page } from "@playwright/test";
import { PASSWORD } from "./db";

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Логін").fill("owner");
  await page.getByLabel("Пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
}

const visibleList = (page: Page) => page.locator('main [data-layout="table"], main [data-layout="cards"]').locator("visible=true").first();

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.goto("/orders");
  await expect(page.getByRole("heading", { name: "Замовлення" })).toBeVisible();
});

test("the list shows every order by number with its statuses, and the cancelled one keeps its number and badge", async ({ page }) => {
  const list = visibleList(page);
  await expect(list).toContainText("#1");
  await expect(list).toContainText("#2");
  await expect(list).toContainText("#3");
  await expect(list).toContainText("оплачено");
  await expect(list).toContainText("не оплачено");
  await expect(list).toContainText("скасовано");
  await expect(list).toContainText("Тест Клієнт");
});

test("AC-23: two orders with the same tracking number are both found by it", async ({ page }) => {
  await page.getByLabel("ТТН").fill("2045-DUP");
  await page.getByRole("button", { name: "Знайти" }).click();
  await expect(page).toHaveURL(/tracking=2045-DUP/);
  const list = visibleList(page);
  await expect(list).toContainText("#1");
  await expect(list).toContainText("#2");
  await expect(list).not.toContainText("#3");
  await expect(page.getByLabel("ТТН")).toHaveValue("2045-DUP");
});

test("a tracking number nobody has shows a message, not an empty table", async ({ page }) => {
  await page.getByLabel("ТТН").fill("no-such-ttn");
  await page.getByRole("button", { name: "Знайти" }).click();
  await expect(page.getByText("За ТТН нічого не знайдено")).toBeVisible();
  await expect(page.locator("table")).toHaveCount(0);
});

test("the list fits the screen without sideways scrolling and offers a new order", async ({ page }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  await expect(page.getByRole("link", { name: "Нове замовлення" }).first()).toBeVisible();
});
