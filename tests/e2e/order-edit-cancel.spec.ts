import { expect, test, type Page } from "@playwright/test";
import { cancelOrdersMadeByTests } from "./cleanup";
import { PASSWORD } from "./db";
import { makeOrder, orderNumberOf } from "./fixtures";

const clean = (s: string) => s.replaceAll("\u00a0", " ");
const main = (page: Page) => page.locator("main");
const card = (page: Page, title: string) => page.locator("section", { has: page.getByRole("heading", { name: title, exact: true }) });
const calcText = async (page: Page) => clean(await card(page, "Розрахунок").innerText());
const moneyText = async (page: Page) => clean(await card(page, "Гроші").innerText());
const formAlert = (page: Page) => page.locator("form").getByRole("alert");
/** The visible row (table row or card) of an order on the payouts screen. */
const payoutRow = (page: Page, orderId: string) =>
  page.locator("main tr:visible, main li:visible").filter({ hasText: new RegExp(`#${orderNumberOf(orderId)}(?!\\d)`) });

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Логін").fill("owner");
  await page.getByLabel("Пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
}

/** «Залишок: N» of a component on the stock screen. */
async function remaining(page: Page, component: string): Promise<number> {
  await page.goto("/stock");
  const text = await page.locator("section", { has: page.getByRole("heading", { name: component, exact: true }) }).first().innerText();
  return Number(/Залишок:\s*(\d+)/.exec(text)![1]);
}

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }) => signIn(page));
test.afterEach(() => {
  cancelOrdersMadeByTests();
});

test("AC-21 / AC-68: 2 → 3 radiators is re-allocated FIFO from scratch: the cost follows, stock follows", async ({ page }) => {
  const before = await remaining(page, "Радіатор");
  const id = makeOrder({ component: "Радіатор", quantity: 2, saleAmount: "500" });
  await page.goto(`/orders/${id}`);
  await expect.poll(async () => moneyText(page)).toMatch(/Собівартість\s*35,00 ₴/); // 1 × 15 + 1 × 20

  await page.getByRole("link", { name: "Редагувати" }).click();
  await expect(page.getByLabel("Радіатор: кількість")).toHaveValue("2");
  await page.getByLabel("Радіатор: кількість").fill("3");
  // The preview counts the order's own two pieces as back on the shelf: 1 × 15 + 2 × 20.
  await expect.poll(() => calcText(page)).toMatch(/Собівартість\s*55,00 ₴/);
  await page.getByRole("button", { name: "Зберегти" }).click();

  await expect(page).toHaveURL(new RegExp(`/orders/${id}$`));
  await expect(card(page, "Склад комплекту")).toContainText("Радіатор × 3");
  await expect(card(page, "Склад комплекту")).toContainText("партія 07.12.2026 × 1");
  await expect(card(page, "Склад комплекту")).toContainText("партія 08.12.2026 × 2");
  await expect.poll(async () => moneyText(page)).toMatch(/Собівартість\s*55,00 ₴/);
  expect(await remaining(page, "Радіатор")).toBe(before - 3);
});

test("AC-22: after shipping the kit and the weight are read-only with the reason, only the fields can be edited", async ({ page }) => {
  await page.goto(`/orders/${makeOrder({ delivery: "shipped" })}`);
  await page.getByRole("link", { name: "Редагувати" }).click();
  await expect(main(page)).toContainText("Після відправлення склад і вага друку не змінюються, а лишається скасування замовлення");
  await expect(card(page, "Склад комплекту")).toContainText("Контролер × 1");
  await expect(page.getByLabel("Контролер: кількість")).toHaveCount(0);
  await expect(page.getByLabel("Вага друку, г")).toHaveCount(0);
  await expect(page.getByLabel("Сума продажу")).toBeEditable();
});

test("AC-67: after shipping the sale amount, tracking number and customer change; cost stays and profit and payout follow", async ({ page }) => {
  const id = makeOrder({ component: "Контролер", quantity: 4, saleAmount: "1700", delivery: "shipped" }); // cost 800,00 ₴
  await page.goto(`/orders/${id}`);
  await expect.poll(async () => moneyText(page)).toMatch(/Чистий прибуток\s*781,00 ₴/);

  await page.getByRole("link", { name: "Редагувати" }).click();
  await page.getByLabel("Сума продажу").fill("1500");
  await page.getByLabel("ТТН").fill("NP-67");
  await page.getByLabel("Клієнт").fill("Виправлений Клієнт");
  await expect.poll(() => calcText(page)).toMatch(/Чистий прибуток\s*595,00 ₴/); // 1 500 × 0,93 − 800
  await expect.poll(() => calcText(page)).toMatch(/Виплата\s*495,00 ₴/);
  await page.getByLabel("Без податку").check();
  await expect.poll(() => calcText(page)).toMatch(/Чистий прибуток\s*700,00 ₴/); // 1 500 − 800
  await page.getByLabel("Без податку").uncheck();
  await expect.poll(() => calcText(page)).toMatch(/Чистий прибуток\s*595,00 ₴/);
  await page.getByRole("button", { name: "Зберегти" }).click();

  await expect(page).toHaveURL(new RegExp(`/orders/${id}$`));
  await expect.poll(async () => moneyText(page)).toMatch(/Чистий прибуток\s*595,00 ₴/);
  await expect.poll(async () => moneyText(page)).toMatch(/Виплата\s*495,00 ₴/);
  await expect.poll(async () => moneyText(page)).toMatch(/Собівартість\s*800,00 ₴/);
  await expect(card(page, "Деталі")).toContainText("NP-67");
  await expect(card(page, "Деталі")).toContainText("Виправлений Клієнт");
  await expect(card(page, "Склад комплекту")).toContainText("Контролер × 4");
});

test("AC-57: a paid, unshipped order whose payout is given is recalculated, and the difference of 186 ₴ is a line of the father's balance, not a rewrite of the given amount", async ({ page }) => {
  const id = makeOrder({ component: "Контролер", quantity: 4, saleAmount: "1700", payment: "paid", given: true }); // payout 681,00 ₴ given
  await page.goto(`/orders/${id}`);
  await expect.poll(async () => moneyText(page)).toMatch(/Виплата\s*681,00 ₴/);
  await page.getByRole("link", { name: "Редагувати" }).click();
  await page.getByLabel("Сума продажу").fill("1500");
  await expect.poll(() => calcText(page)).toMatch(/Виплата\s*495,00 ₴/);
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${id}$`));
  await expect.poll(async () => moneyText(page)).toMatch(/Чистий прибуток\s*595,00 ₴/);
  await expect.poll(async () => moneyText(page)).toMatch(/Виплата\s*495,00 ₴/);

  // The given 681 ₴ is not rewritten: the 186 ₴ difference is a line of the father's balance (AC-57).
  await page.goto("/payouts");
  await expect(payoutRow(page, id)).toContainText("суму змінено");
  await expect(payoutRow(page, id)).toContainText("віддано 681,00 ₴");
  await expect(payoutRow(page, id)).toContainText("−186,00 ₴");
});

test("AC-75: in the edit form a sale amount with three decimals is refused beside the field and nothing is saved", async ({ page }) => {
  const id = makeOrder();
  await page.goto(`/orders/${id}`);
  await page.getByRole("link", { name: "Редагувати" }).click();
  await page.getByLabel("Сума продажу").fill("1700,555");
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page.getByText("Сума продажу має бути числом не меншим за нуль із точністю до копійки")).toBeVisible();
  await expect(page).toHaveURL(/edit=1/);
  await page.goto(`/orders/${id}`);
  await expect.poll(async () => moneyText(page)).toMatch(/Сума продажу\s*500,00 ₴/);
});

test("AC-29: cancelling a shipped order asks first; «Не скасовувати» changes nothing, «Так, скасувати» returns the stock and zeroes the money", async ({ page }) => {
  const before = await remaining(page, "Контролер");
  const id = makeOrder({ delivery: "shipped" });
  expect(await remaining(page, "Контролер")).toBe(before - 1);

  await page.goto(`/orders/${id}`);
  await page.getByRole("link", { name: "Скасувати" }).click();
  const panel = page.getByRole("group", { name: /Скасувати замовлення #\d+\?/ });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("компоненти повернуться в ті самі партії");
  await expect(panel).toContainText("прибуток і виплата стануть 0");
  await panel.getByRole("link", { name: "Не скасовувати" }).click();
  await expect(main(page).locator('[data-status="cancelled"]')).toHaveCount(0);
  expect(await remaining(page, "Контролер")).toBe(before - 1);

  await page.goto(`/orders/${id}`);
  await page.getByRole("link", { name: "Скасувати" }).click();
  await page.getByRole("button", { name: "Так, скасувати" }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${id}$`));
  await expect(main(page).locator('[data-status="cancelled"]')).toBeVisible();
  await expect(main(page)).toContainText("Компоненти повернено на склад");
  await expect.poll(async () => moneyText(page)).toMatch(/Чистий прибуток\s*0,00 ₴/);
  await expect.poll(async () => moneyText(page)).toMatch(/Виплата\s*0,00 ₴/);
  await expect(page.getByRole("link", { name: "Редагувати" })).toHaveCount(0);
  expect(await remaining(page, "Контролер")).toBe(before);
});

test("AC-32: cancelling an order whose payout is given names the given amount, and after the confirmation keeps it as a line of the balance", async ({ page }) => {
  const id = makeOrder({ payment: "paid", delivery: "shipped", given: true });
  await page.goto(`/orders/${id}`);
  await page.getByRole("link", { name: "Скасувати" }).click();
  const panel = page.getByRole("group", { name: /Скасувати замовлення/ });
  await expect(panel).toContainText("165,00 ₴");
  await expect(panel).toContainText("лишиться окремим рядком у балансі Батька");

  // Confirming does what the panel promised: the 165 ₴ stays as a line of the balance, the payout of the order is annulled (AC-32).
  await panel.getByRole("button", { name: "Так, скасувати" }).click();
  await expect(main(page).locator('[data-status="cancelled"]')).toBeVisible();
  await page.goto("/payouts");
  await expect(payoutRow(page, id)).toContainText("скасовано");
  await expect(payoutRow(page, id)).toContainText("віддано 165,00 ₴");
  await expect(payoutRow(page, id)).toContainText("−165,00 ₴");
});

test("AC-52: an imported order cannot be cancelled and says why; its edit has no kit", async ({ page }) => {
  await page.goto("/orders");
  await page.locator("main").getByText("#5", { exact: true }).locator("visible=true").first().click();
  await page.getByRole("link", { name: "Скасувати" }).click();
  await page.getByRole("button", { name: "Так, скасувати" }).click();
  await expect(main(page).getByRole("alert").filter({ hasText: "не прив'язані до партій системи" })).toBeVisible();
  await expect(main(page).locator('[data-status="cancelled"]')).toHaveCount(0);

  await page.getByRole("link", { name: "Редагувати" }).click();
  await expect(page.getByRole("heading", { name: "Склад комплекту" })).toHaveCount(0);
  await expect(page.getByLabel("Вага друку, г")).toHaveCount(0);
  // R2: the money of an imported order is locked, the form says so instead of letting a refused edit be typed
  await expect(page.getByLabel("Сума продажу")).not.toBeEditable();
  await expect(page.getByLabel("Без податку")).toBeDisabled();
  await expect(main(page)).toContainText("прибуток і виплата збережені як перенесено");
  await expect(formAlert(page)).toHaveCount(0);
});

test("the edit form and the cancel panel fit 360 px and 1 280 px", async ({ page }) => {
  const id = makeOrder();
  for (const query of ["?edit=1", "?confirm=cancel"]) {
    await page.goto(`/orders/${id}${query}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow, query).toBe(false);
  }
});
