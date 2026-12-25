import { expect, test, type Browser, type Page } from "@playwright/test";
import { cancelOrdersMadeByTests } from "./cleanup";
import { PASSWORD } from "./db";
import { makeOrder, orderNumberOf } from "./fixtures";

const clean = (s: string) => s.replaceAll("\u00a0", " ");
const main = (page: Page) => page.locator("main");

/** 4 controllers (800,00 ₴) sold for 1 700,00 ₴: profit 781,00 ₴, payout 681,00 ₴. */
const SALE_681 = { component: "Контролер", quantity: 4, saleAmount: "1700" } as const;
const KOP_681 = 68100;

async function signIn(page: Page, login = "owner") {
  await page.goto("/login");
  await page.getByLabel("Логін").fill(login);
  await page.getByLabel("Пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
}

const kopOf = (text: string): number => {
  const m = /([\d ]+),(\d{2}) ₴/.exec(clean(text));
  if (!m) throw new Error(`No amount in: ${text}`);
  return Number(m[1].replaceAll(" ", "")) * 100 + Number(m[2]);
};

/** «Належить Батькові» as kopecks. */
async function owedKop(page: Page): Promise<number> {
  await page.goto("/payouts");
  await expect(page.getByRole("heading", { name: "Виплати", level: 1 })).toBeVisible();
  const tile = page.locator("div", { hasText: /^Належить Батькові/ }).last();
  return kopOf(await tile.innerText());
}

/** The visible row (table row or card) of an order on the payouts screen. */
const rowOf = (page: Page, orderId: string) =>
  page.locator("main tr:visible, main li:visible").filter({ hasText: new RegExp(`#${orderNumberOf(orderId)}(?!\\d)`) });

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }) => signIn(page));
test.afterEach(() => {
  cancelOrdersMadeByTests();
});

test("AC-25: giving a payout of 681 ₴ turns it to «віддано» and lowers what is still owed by 681 ₴", async ({ page }) => {
  const base = await owedKop(page);
  const id = makeOrder({ ...SALE_681, payment: "paid" });
  expect(await owedKop(page)).toBe(base + KOP_681);
  await expect(rowOf(page, id)).toContainText("не віддано");
  await expect(rowOf(page, id)).toContainText("681,00 ₴");

  await rowOf(page, id).getByRole("button", { name: "Віддано" }).click();
  await expect(rowOf(page, id)).toContainText("віддано");
  await expect(rowOf(page, id)).not.toContainText("не віддано");
  await expect.poll(async () => kopOf(await page.locator("div", { hasText: /^Належить Батькові/ }).last().innerText())).toBe(base);
});

test("AC-70: taking the «віддано» mark off makes the payout owed again", async ({ page }) => {
  const base = await owedKop(page);
  const id = makeOrder({ ...SALE_681, payment: "paid", given: true });
  expect(await owedKop(page)).toBe(base);
  await expect(rowOf(page, id).locator('[data-status="given"]')).toBeVisible();

  await rowOf(page, id).getByRole("button", { name: "Зняти відмітку" }).click();
  await expect(rowOf(page, id)).toContainText("не віддано");
  await expect.poll(async () => kopOf(await page.locator("div", { hasText: /^Належить Батькові/ }).last().innerText())).toBe(base + KOP_681);
});

test("AC-71 / AC-54: an order paid again after a cancelled one does not wipe the given money: the 681 ₴ stays on its own row", async ({ page }) => {
  const base = await owedKop(page);
  const first = makeOrder({ ...SALE_681, payment: "paid", given: true });
  await page.goto("/payouts");
  await expect(rowOf(page, first).locator('[data-status="given"]')).toBeVisible();
  await expect(rowOf(page, first)).toContainText("681,00 ₴");

  // Taking the payment off and paying again through the screens: the 681 ₴ already handed over is not wiped,
  // so the same payout is still covered and nothing is owed for it a second time (ADR-0006).
  await page.goto(`/orders/${first}`);
  await page.getByRole("link", { name: "Зняти оплату" }).click();
  await page.getByRole("button", { name: "Так, зняти оплату" }).click();
  await page.getByRole("button", { name: "Відмітити оплачено" }).click();
  expect(await owedKop(page)).toBe(base);
  await expect(rowOf(page, first)).toContainText("681,00 ₴");
  // Pressing «Віддано» now hands over nothing more: the balance does not move and the row is marked given.
  await rowOf(page, first).getByRole("button", { name: "Віддано" }).click();
  await expect(rowOf(page, first).locator('[data-status="given"]')).toBeVisible();
  expect(await owedKop(page)).toBe(base);
});

test("AC-54: taking the payment off after the payout was given leaves the 681 ₴ handed over as a line of «Коригування» with the reason and the difference", async ({ page }) => {
  const id = makeOrder({ ...SALE_681, payment: "paid", given: true });
  await page.goto(`/orders/${id}`);
  await page.getByRole("link", { name: "Зняти оплату" }).click();
  await page.getByRole("button", { name: "Так, зняти оплату" }).click();
  await expect(main(page).locator('[data-status="unpaid"]')).toBeVisible();

  await page.goto("/payouts");
  await expect(page.getByRole("heading", { name: "Коригування" })).toBeVisible();
  await expect(rowOf(page, id)).toContainText("оплату знято");
  await expect(rowOf(page, id)).toContainText("віддано 681,00 ₴");
  await expect(rowOf(page, id)).toContainText("−681,00 ₴");
  await expect(rowOf(page, id).locator('[data-status="given"]')).toHaveCount(0); // it is not listed as a payout still to give
});

test("AC-27: the payout of an unpaid order is listed apart as expected and is not part of what is owed", async ({ page }) => {
  const base = await owedKop(page);
  const id = makeOrder({ ...SALE_681 });
  expect(await owedKop(page)).toBe(base);
  const section = page.locator("section", { has: page.getByRole("heading", { name: /Очікувані/ }) });
  await expect(section).toBeVisible();
  await expect(rowOf(page, id)).toContainText("681,00 ₴");
  await expect(rowOf(page, id)).toContainText("чекає оплати");
});

test("AC-69: «Віддано» for an unpaid order is refused with the reason and nothing changes", async ({ page }) => {
  const id = makeOrder({ ...SALE_681 });
  await page.goto("/payouts");
  await rowOf(page, id).getByRole("button", { name: "Віддано" }).click();
  await expect(rowOf(page, id).getByRole("alert")).toContainText("Виплата належить лише тоді, коли замовлення оплачене");
  await expect(rowOf(page, id)).toContainText("чекає оплати");
});

test("zero payout: a profit under 100 ₴ gives a payout of 0 with the warning and no «Віддано»", async ({ page }) => {
  const id = makeOrder({ saleAmount: "250", payment: "paid" }); // 250 × 0,93 − 200 = 32,50 ₴
  await page.goto("/payouts");
  await expect(rowOf(page, id)).toContainText("0,00 ₴");
  await expect(rowOf(page, id)).toContainText("прибуток замовлення менший за 100 грн");
  await expect(rowOf(page, id).getByRole("button", { name: "Віддано" })).toHaveCount(0);
});

test("AC-32 / AC-50: a given payout of a cancelled order stays as an adjustment, the balance can show a debt, and new payouts repay it by themselves", async ({ page }) => {
  const base = await owedKop(page);
  const cancelled = makeOrder({ ...SALE_681, payment: "paid", delivery: "shipped", given: true, cancelled: true });
  await page.goto("/payouts");

  const after = base - KOP_681;
  if (after < 0) {
    await expect(main(page)).toContainText("Борг Батька");
    await expect(main(page).getByRole("status").filter({ hasText: "Борг Батька" })).toContainText(clean(`${Math.trunc(-after / 100)},${String(-after % 100).padStart(2, "0")} ₴`));
    await expect(main(page)).toContainText("Гаситься автоматично з нових виплат");
    expect(await owedKop(page)).toBe(0);
  } else {
    expect(await owedKop(page)).toBe(after);
  }
  const adjustments = page.locator("section", { has: page.getByRole("heading", { name: "Коригування", exact: true }) });
  await expect(adjustments).toContainText("скасовано");
  await expect(adjustments).toContainText("віддано 681,00 ₴");
  await expect(adjustments).toContainText("−681,00 ₴");
  await expect(adjustments.locator("tr:visible, li:visible").filter({ hasText: `#${orderNumberOf(cancelled)}` })).toBeVisible();

  // A new paid payout of 681 ₴ repays the debt with no action of its own (AC-50).
  makeOrder({ ...SALE_681, payment: "paid" });
  expect(await owedKop(page)).toBe(base);
  await expect(main(page)).not.toContainText("Борг Батька");
});

test("AC-28: the father sees the same amount owed and the same statuses as the owner", async ({ page, browser }: { page: Page; browser: Browser }) => {
  const given = makeOrder({ ...SALE_681, payment: "paid", given: true });
  const open = makeOrder({ component: "Кулер", saleAmount: "500", payment: "paid" }); // 1 fan: payout 270,00 ₴
  const owner = { owed: await owedKop(page), given: clean(await rowOf(page, given).innerText()), open: clean(await rowOf(page, open).innerText()) };

  const context = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
  const father = await context.newPage();
  try {
    await signIn(father, "father");
    expect(await owedKop(father)).toBe(owner.owed);
    expect(clean(await rowOf(father, given).innerText())).toBe(owner.given);
    expect(clean(await rowOf(father, open).innerText())).toBe(owner.open);
  } finally {
    await context.close();
  }
});

test("the payouts screen fits the screen without sideways scrolling", async ({ page }) => {
  makeOrder({ ...SALE_681, payment: "paid" });
  makeOrder({ component: "Кулер", saleAmount: "500" });
  await page.goto("/payouts");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});
