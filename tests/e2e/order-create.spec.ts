import { expect, test, type Page } from "@playwright/test";
import { cancelOrdersMadeByTests } from "./cleanup";
import { PASSWORD } from "./db";

const clean = (s: string) => s.replaceAll("\u00a0", " ");
const calc = (page: Page) => page.locator("section", { has: page.getByRole("heading", { name: "Розрахунок" }) });
const calcText = async (page: Page) => clean(await calc(page).innerText());
const formAlert = (page: Page) => page.locator("form").getByRole("alert");

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Логін").fill("owner");
  await page.getByLabel("Пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
}

async function openForm(page: Page) {
  await page.goto("/orders");
  await page.getByRole("link", { name: "Нове замовлення" }).first().click();
  await expect(page.getByRole("heading", { name: "Нове замовлення" })).toBeVisible();
}

async function addComponent(page: Page, name: string, quantity: string) {
  await page.getByLabel("Додати компонент").selectOption({ label: name });
  await page.getByLabel(`${name}: кількість`).fill(quantity);
}

async function fillSale(page: Page, values: { amount?: string; weight?: string; source?: string }) {
  if (values.weight !== undefined) await page.getByLabel("Вага друку, г").fill(values.weight);
  if (values.amount !== undefined) await page.getByLabel("Сума продажу").fill(values.amount);
  if (values.source !== undefined) await page.getByLabel("Джерело").selectOption({ label: values.source });
}

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }) => {
  await signIn(page);
  await openForm(page);
});
test.afterEach(() => {
  cancelOrdersMadeByTests();
});

test("AC-14 / AC-08: the preset fills the kit, 4 fans instead of 3 and 120 g give a print of 72,00 ₴, and the order is saved", async ({ page }) => {
  await page.getByLabel("Пресет").selectOption({ label: "3 кулери і БЖ" });
  await expect(page.getByLabel("Кулер: кількість")).toHaveValue("3");
  await expect(page.getByLabel("Контролер: кількість")).toHaveValue("1");
  await expect(page.getByLabel("Блок живлення: кількість")).toHaveValue("1");

  await page.getByLabel("Кулер: кількість").fill("4");
  await fillSale(page, { weight: "120", amount: "1700", source: "ОЛХ" });
  await page.getByLabel("Клієнт").fill(`E2E ${page.viewportSize()?.width}`);
  await expect.poll(() => calcText(page)).toMatch(/Друк\s*72,00 ₴/);

  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);

  await page.goto("/orders");
  await expect(page.locator("main")).toContainText(`E2E ${page.viewportSize()?.width}`);
  await page.goto("/stock");
  await expect(page.locator("section", { has: page.getByRole("heading", { name: "Кулер", exact: true }) })).toContainText("Залишок: 6");
});

test("AC-09: saving without a source, an amount or a kit names what is missing", async ({ page }) => {
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page.getByText("Оберіть джерело замовлення")).toBeVisible();

  await fillSale(page, { source: "ОЛХ" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page.getByText("Сума продажу має бути числом не меншим за нуль")).toBeVisible();

  await fillSale(page, { amount: "100" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(formAlert(page).filter({ hasText: "Додайте до замовлення склад комплекту" })).toBeVisible();
  await expect(page).toHaveURL(/\/orders\/new$/);
});

test("AC-75: a sale amount that is not a number, is negative or has three decimals is refused beside the field", async ({ page }) => {
  await addComponent(page, "Контролер", "1");
  await fillSale(page, { source: "ОЛХ" });
  for (const amount of ["1700,555", "-5", "abc"]) {
    await fillSale(page, { amount });
    await page.getByRole("button", { name: "Зберегти" }).click();
    await expect(page.getByText("Сума продажу має бути числом не меншим за нуль із точністю до копійки")).toBeVisible();
    await expect(page).toHaveURL(/\/orders\/new$/);
  }
  await fillSale(page, { amount: "0" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/); // zero is allowed
});

test("AC-15: a print weight that is not a number, is negative or has two decimals is refused", async ({ page }) => {
  await addComponent(page, "Контролер", "1");
  await fillSale(page, { source: "ОЛХ", amount: "300" });
  for (const weight of ["12,34", "-1", "abc"]) {
    await fillSale(page, { weight });
    await page.getByRole("button", { name: "Зберегти" }).click();
    await expect(page.getByText("Вага друку має бути числом не меншим за нуль із точністю до 0,1 г")).toBeVisible();
    await expect(page).toHaveURL(/\/orders\/new$/);
  }
});

test("AC-10: 3 power supplies when 2 are left is blocked, says how many are missing and the form stays open", async ({ page }) => {
  await addComponent(page, "Блок живлення", "3");
  await fillSale(page, { source: "ОЛХ", amount: "900" });
  await expect(formAlert(page).filter({ hasText: "бракує 1 шт." }).first()).toBeVisible();
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(formAlert(page).filter({ hasText: "не може бути від'ємним" }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/orders\/new$/);
  await expect(page.getByLabel("Блок живлення: кількість")).toHaveValue("3");
});

test("AC-19: «Без податку» turns the profit of 1 700 ₴ sale with 800 ₴ cost into 900 ₴", async ({ page }) => {
  await addComponent(page, "Контролер", "4"); // 4 × 200 ₴
  await fillSale(page, { source: "ОЛХ", amount: "1700" });
  await expect.poll(() => calcText(page)).toMatch(/Собівартість\s*800,00 ₴/);
  await expect.poll(() => calcText(page)).toMatch(/Чистий прибуток\s*781,00 ₴/); // 1 700 × 0,93 − 800
  await page.getByLabel("Без податку").check();
  await expect.poll(() => calcText(page)).toMatch(/Чистий прибуток\s*900,00 ₴/);
  await expect.poll(() => calcText(page)).toMatch(/Виплата\s*800,00 ₴/);
});

test("AC-26: a profit of 60 ₴ gives a payout of 0 and the warning", async ({ page }) => {
  await addComponent(page, "Контролер", "1"); // 200 ₴
  await fillSale(page, { source: "ОЛХ", amount: "260" });
  await page.getByLabel("Без податку").check();
  await expect.poll(() => calcText(page)).toMatch(/Чистий прибуток\s*60,00 ₴/);
  await expect.poll(() => calcText(page)).toMatch(/Виплата\s*0,00 ₴/);
  await expect(calc(page)).toContainText("менший за 100 грн");
});

test("AC-11: a newer batch can be chosen instead of the proposed oldest one and the cost follows the choice", async ({ page }) => {
  await addComponent(page, "Радіатор", "1");
  await expect.poll(() => calcText(page)).toMatch(/Собівартість\s*15,00 ₴/); // FIFO: the batch of 07.12 at 15 ₴
  await page.getByRole("button", { name: "Обрати іншу партію" }).click();
  await page.getByLabel("Радіатор: партія 07.12.2026, взяти").fill("");
  await page.getByLabel("Радіатор: партія 08.12.2026, взяти").fill("1");
  await expect.poll(() => calcText(page)).toMatch(/Собівартість\s*20,00 ₴/);
  await fillSale(page, { source: "ОЛХ", amount: "100" });
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
});

test("AC-11: a manual choice of no batch is not turned into FIFO: no figures are shown and saving is refused", async ({ page }) => {
  await addComponent(page, "Радіатор", "1");
  await page.getByRole("button", { name: "Обрати іншу партію" }).click();
  await page.getByLabel("Радіатор: партія 07.12.2026, взяти").fill("");
  await fillSale(page, { source: "ОЛХ", amount: "100" });
  await expect(calc(page)).toContainText("Розрахунок буде, коли склад покриє кількість");
  await page.getByRole("button", { name: "Зберегти" }).click();
  // Wait for the refusal itself first: a URL that has not changed yet proves nothing.
  await expect(formAlert(page).first()).toBeVisible();
  await expect(page).toHaveURL(/\/orders\/new$/);
});

test("AC-68: changing the quantity drops the batch chosen by hand, FIFO is proposed again and the choice can be made once more", async ({ page }) => {
  await addComponent(page, "Радіатор", "1");
  await page.getByRole("button", { name: "Обрати іншу партію" }).click();
  await page.getByLabel("Радіатор: партія 07.12.2026, взяти").fill("");
  await page.getByLabel("Радіатор: партія 08.12.2026, взяти").fill("1");
  await expect.poll(() => calcText(page)).toMatch(/Собівартість\s*20,00 ₴/); // the newer batch, chosen by hand

  await page.getByLabel("Радіатор: кількість").fill("2");
  await expect.poll(() => calcText(page)).toMatch(/Собівартість\s*35,00 ₴/); // FIFO again: 1 × 15 + 1 × 20
  await expect(page.getByLabel("Радіатор: партія 08.12.2026, взяти")).toHaveCount(0); // the manual choice is gone
  await page.getByRole("button", { name: "Обрати іншу партію" }).click(); // and can be made again
  await expect(page.getByLabel("Радіатор: партія 08.12.2026, взяти")).toBeVisible();
});

test("AC-12: the exhausted batch is not offered and a batch with 1 left for 3 needed says to take 2 more from another", async ({ page }) => {
  await addComponent(page, "Радіатор", "3");
  await page.getByRole("button", { name: "Обрати іншу партію" }).click();
  await expect(page.getByLabel("Радіатор: партія 06.12.2026, взяти")).toHaveCount(0); // exhausted
  await page.getByLabel("Радіатор: партія 07.12.2026, взяти").fill("1");
  await page.getByLabel("Радіатор: партія 08.12.2026, взяти").fill("");
  const hint = page.locator("form").getByRole("status").filter({ hasText: "Бракує 2 шт." });
  await expect(hint).toBeVisible();
  await expect(hint).toContainText("добрати 2 з партії 08.12.2026");
});

test("the form fits the screen: sections stack on a phone and the calculation sits to the right on the wide screen", async ({ page }) => {
  await page.getByLabel("Пресет").selectOption({ label: "3 кулери і БЖ" });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  const sale = await page.locator("section", { has: page.getByRole("heading", { name: "Продаж" }) }).boundingBox();
  const card = await calc(page).boundingBox();
  if ((page.viewportSize()?.width ?? 0) >= 1280) expect(card!.x).toBeGreaterThan(sale!.x + sale!.width - 1);
  else expect(card!.y).toBeGreaterThan(sale!.y + sale!.height - 1);
});

test("review R5 / AC-75: a sale amount with three decimals shows dashes and the reason, not a result of 0,00 ₴", async ({ page }) => {
  await addComponent(page, "Кулер", "1");
  await fillSale(page, { amount: "1700", weight: "0" });
  await expect.poll(() => calcText(page)).toMatch(/Чистий прибуток\s+[1-9]/);
  await page.getByLabel("Сума продажу").fill("1700,555");
  await expect(calc(page).getByRole("status")).toContainText("Розрахунку немає");
  const text = await calcText(page);
  expect(text).not.toContain("0,00 ₴");
  expect(text.match(/—/g)?.length).toBeGreaterThanOrEqual(3);
  await page.getByLabel("Сума продажу").fill("1700");
  await expect(calc(page).getByRole("status")).toHaveCount(0);
  await expect.poll(() => calcText(page)).toMatch(/Чистий прибуток\s+[1-9]/);
});
