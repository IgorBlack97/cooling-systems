import { expect, test, type Browser, type Page } from "@playwright/test";
import { createCatalogService } from "../../src/modules/inventory/app";
import { createDb } from "../../src/shared/db/client";
import { cancelOrdersMadeByTests } from "./cleanup";
import { E2E_DB_URL, PASSWORD } from "./db";

const clean = (s: string) => s.replaceAll("\u00a0", " ");
const main = (page: Page) => page.locator("main");

async function signIn(page: Page, login: string) {
  await page.goto("/login");
  await page.getByLabel("Логін").fill(login);
  await page.getByLabel("Пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
}

/** A component of its own for the journey, so the other specs keep their numbers; its batch costs 0,00 ₴. */
function makeJourneyComponent(name: string) {
  const db = createDb(E2E_DB_URL);
  try {
    createCatalogService({ db }).createComponent({ name });
  } finally {
    db.$client.close();
  }
}

const owedOn = async (page: Page): Promise<string> => {
  await page.goto("/payouts");
  return clean(await page.locator("div", { hasText: /^Належить Батькові/ }).last().innerText());
};

test.afterEach(() => {
  cancelOrdersMadeByTests();
});

test("one journey on this screen size: batch → order → shipped → paid → payout given, and the father sees the same", async ({ page, browser }: { page: Page; browser: Browser }) => {
  const name = `E2E Журнал ${page.viewportSize()?.width}`;
  makeJourneyComponent(name);
  await signIn(page, "owner");

  // A batch of 5 pieces at 0 ₴.
  await page.goto("/stock/batches/new");
  await page.getByLabel("Компонент").selectOption({ label: name });
  await page.getByLabel("Кількість").fill("5");
  await page.getByLabel("Ціна за шт").fill("0");
  await page.getByLabel("Магазин").selectOption({ label: "Prom" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(/\/stock$/);
  await expect(page.locator("section", { has: page.getByRole("heading", { name, exact: true }) })).toContainText("Залишок: 5");

  // An order for two of them, sold for 1 000 ₴: payout 1 000 × 0,93 − 100 = 830 ₴.
  await page.goto("/orders/new");
  await page.getByLabel("Додати компонент").selectOption({ label: name });
  await page.getByLabel(`${name}: кількість`).fill("2");
  await page.getByLabel("Сума продажу").fill("1000");
  await page.getByLabel("Джерело").selectOption({ label: "ОЛХ" });
  await expect.poll(async () => clean(await page.locator("section", { has: page.getByRole("heading", { name: "Розрахунок" }) }).innerText())).toMatch(/Виплата\s*830,00 ₴/);
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  const number = (await page.getByRole("heading", { level: 1 }).innerText()).replace("#", "");

  // Shipped, then paid (the order of cash on delivery), then the payout is given.
  await page.getByRole("button", { name: "Відмітити відправлено" }).click();
  await expect(main(page).locator('[data-status="shipped"]').first()).toBeVisible();
  await page.getByRole("button", { name: "Відмітити оплачено" }).click();
  await expect(main(page).locator('[data-status="paid"]').first()).toBeVisible();

  await page.goto("/payouts");
  const row = (p: Page) => p.locator("main tr:visible, main li:visible").filter({ hasText: new RegExp(`#${number}(?!\\d)`) });
  await expect(row(page)).toContainText("830,00 ₴");
  await row(page).getByRole("button", { name: "Віддано" }).click();
  await expect(row(page).locator('[data-status="given"]')).toBeVisible();
  await expect(row(page).locator('[data-status="not_given"]')).toHaveCount(0);

  // The father sees the same balance and the same status.
  const owner = { owed: await owedOn(page), row: clean(await row(page).innerText()) };
  const context = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
  const father = await context.newPage();
  try {
    await signIn(father, "father");
    expect(await owedOn(father)).toBe(owner.owed);
    expect(clean(await row(father).innerText())).toBe(owner.row);
  } finally {
    await context.close();
  }

  // And the stock went down by the two pieces that were sold.
  await page.goto("/stock");
  await expect(page.locator("section", { has: page.getByRole("heading", { name, exact: true }) })).toContainText("Залишок: 3");
});
