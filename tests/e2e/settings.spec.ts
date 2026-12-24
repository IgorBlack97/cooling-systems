import { expect, test, type Page } from "@playwright/test";
import { createSettingsService } from "../../src/modules/orders/app/settings";
import { createDb } from "../../src/shared/db/client";
import { cancelOrdersMadeByTests } from "./cleanup";
import { E2E_DB_URL, PASSWORD } from "./db";
import { makeOrder } from "./fixtures";

const clean = (s: string) => s.replaceAll("\u00a0", " ");
const card = (page: Page, title: string) => page.locator("section", { has: page.getByRole("heading", { name: title, exact: true }) });

/** The seed values; every spec after this one assumes them. */
function restoreSettings() {
  const db = createDb(E2E_DB_URL);
  try {
    createSettingsService({ db }).saveSettings({ taxCoeff: "0.93", pricePerGram: "0.60" });
  } finally {
    db.$client.close();
  }
}

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Логін").fill("owner");
  await page.getByLabel("Пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
}

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Налаштування" })).toBeVisible();
});
test.afterEach(() => {
  restoreSettings();
  cancelOrdersMadeByTests();
});

async function save(page: Page, values: { taxCoeff?: string; pricePerGram?: string }) {
  if (values.taxCoeff !== undefined) await page.getByLabel("Коефіцієнт податку").fill(values.taxCoeff);
  if (values.pricePerGram !== undefined) await page.getByLabel("Ціна грама друку").fill(values.pricePerGram);
  await page.getByRole("button", { name: "Зберегти" }).click();
}

test("the current values and the hint are shown", async ({ page }) => {
  await expect(page.getByLabel("Коефіцієнт податку")).toHaveValue("0,93");
  await expect(page.getByLabel("Ціна грама друку")).toHaveValue("0,60");
  await expect(page.locator("main")).toContainText("Діє лише на нові замовлення");
});

test("AC-47: 0,93 → 0,92 applies to new orders only; the order made before keeps 0,93", async ({ page }) => {
  const oldOrder = makeOrder({ saleAmount: "500" }); // 500 × 0,93 − 200 = 265,00 ₴
  await save(page, { taxCoeff: "0,92" });
  await expect(page.getByRole("status").filter({ hasText: "Збережено, діє для нових замовлень" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Коефіцієнт податку")).toHaveValue("0,92");

  const newOrder = makeOrder({ saleAmount: "500" }); // 500 × 0,92 − 200 = 260,00 ₴
  await page.goto(`/orders/${newOrder}`);
  await expect(card(page, "Гроші")).toContainText(/Чистий прибуток\s*260,00/);
  await page.goto(`/orders/${oldOrder}`);
  await expect(card(page, "Гроші")).toContainText(/Чистий прибуток\s*265,00/);
});

test("AC-47: the price of a gram applies to new orders only", async ({ page }) => {
  await save(page, { pricePerGram: "1,50" });
  await expect(page.getByRole("status").filter({ hasText: "Збережено" })).toBeVisible();
  await page.goto("/orders/new");
  await page.getByLabel("Додати компонент").selectOption({ label: "Контролер" });
  await page.getByLabel("Вага друку, г").fill("100");
  await page.getByLabel("Сума продажу").fill("500");
  await expect.poll(async () => clean(await card(page, "Розрахунок").innerText())).toMatch(/Друк\s*150,00 ₴/); // 100 g × 1,50 ₴
});

test("AC-48: a coefficient of 0, above 1 or with three decimals is refused beside the field", async ({ page }) => {
  for (const taxCoeff of ["0", "1,01", "0,925", "abc"]) {
    await save(page, { taxCoeff });
    await expect(page.getByText("Коефіцієнт має бути більшим за нуль, не більшим за одиницю й мати не більше двох знаків після коми")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Збережено" })).toHaveCount(0);
  }
  await page.reload();
  await expect(page.getByLabel("Коефіцієнт податку")).toHaveValue("0,93"); // nothing was saved
  await save(page, { taxCoeff: "1" });
  await expect(page.getByRole("status").filter({ hasText: "Збережено" })).toBeVisible(); // 1 is allowed
});

test("AC-76: a price of a gram that is negative, not a number or has three decimals is refused beside the field", async ({ page }) => {
  for (const pricePerGram of ["-1", "abc", "0,555"]) {
    await save(page, { pricePerGram });
    await expect(page.getByText("Ціна грама має бути числом не меншим за нуль із точністю до копійки")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Збережено" })).toHaveCount(0);
  }
  await page.reload();
  await expect(page.getByLabel("Ціна грама друку")).toHaveValue("0,60");
  await save(page, { pricePerGram: "0" });
  await expect(page.getByRole("status").filter({ hasText: "Збережено" })).toBeVisible(); // zero is allowed
});

test("a refused save keeps what was typed", async ({ page }) => {
  await save(page, { taxCoeff: "0,925", pricePerGram: "2" });
  await expect(page.getByLabel("Коефіцієнт податку")).toHaveValue("0,925");
  await expect(page.getByLabel("Ціна грама друку")).toHaveValue("2");
});

test("the screen fits without sideways scrolling", async ({ page }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});
