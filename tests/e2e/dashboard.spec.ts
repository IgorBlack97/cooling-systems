import { expect, test, type Page } from "@playwright/test";
import { PASSWORD } from "./db";

const text = async (page: Page) => (await page.locator("main").innerText()).replaceAll("\u00a0", " ");

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Логін").fill("owner");
  await page.getByLabel("Пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
});

test("AC-34: stock per component, purchased, sold and the separate «з них оплачено» line", async ({ page }) => {
  const body = await text(page);
  expect(body).toContain("2 980,00 ₴");
  expect(body).toContain("1 500,00 ₴");
  expect(body).toMatch(/з них оплачено\s*1 000,00 ₴/);
  const stock = page.getByRole("region").filter({ hasText: "Залишки" }).or(page.locator("section", { hasText: "Залишки" })).last();
  await expect(stock).toContainText("Кулер");
  await expect(stock.locator('[data-layout="cards"], [data-layout="table"]').locator("visible=true").first()).toContainText("10");
});

test("AC-35: the preset gives 2 kits and names the power supply as the limit", async ({ page }) => {
  const kits = page.locator("section", { hasText: "Комплекти за пресетами" });
  await expect(kits).toContainText("3 кулери і БЖ");
  await expect(kits.locator("visible=true").first()).toContainText("Що обмежує");
  await expect(kits.locator("visible=true").first()).toContainText("Блок живлення");
  await expect(kits.locator("visible=true").first()).toContainText("2");
});

test("AC-36 / AC-66: a component below or exactly at its threshold is listed with a link to set it; one without a threshold is not", async ({ page }) => {
  const low = page.locator("section", { hasText: "Закінчується" }).first();
  await expect(low).toContainText("Блок живлення");
  await expect(low).toContainText("2 / поріг 3");
  await expect(low).toContainText("Перехідник");
  await expect(low).toContainText("3 / поріг 3");
  await expect(low).not.toContainText("Кулер");
  await expect(low).not.toContainText("Контролер");
  await expect(low.getByRole("link", { name: "Задати поріг" })).toHaveCount(2);
});

test("AC-37: the cancelled order is not in the sold total and its loss is not shown", async ({ page }) => {
  const body = await text(page);
  expect(body).not.toContain("777");
  expect(body).not.toContain("150,00");
  expect(body).not.toMatch(/збит/i);
});

test("the layout fits the screen and uses two columns only on the wide one", async ({ page }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  const wide = (page.viewportSize()?.width ?? 0) >= 1280;
  const kits = await page.locator("section", { hasText: "Комплекти за пресетами" }).boundingBox();
  const low = await page.locator("section", { hasText: "Закінчується" }).first().boundingBox();
  if (wide) expect(Math.abs((kits?.y ?? 0) - (low?.y ?? 99))).toBeLessThan(4); // side by side
  else expect((low?.y ?? 0) > (kits?.y ?? 0) + (kits?.height ?? 0) - 1).toBe(true); // stacked
  await page.screenshot({ path: `test-results/dashboard-${page.viewportSize()?.width}.png`, fullPage: true });
});
