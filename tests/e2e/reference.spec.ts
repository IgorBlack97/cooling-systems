import { expect, test, type Page } from "@playwright/test";
import { cancelOrdersMadeByTests, removeCatalogRecordsMadeByTests } from "./cleanup";
import { PASSWORD } from "./db";
import { makeOrder } from "./fixtures";

const main = (page: Page) => page.locator("main");
const NAME_ERROR = "Назва має бути непорожньою та унікальною";

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Логін").fill("owner");
  await page.getByLabel("Пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
}

const record = (page: Page, name: string) => page.locator("main a:visible", { hasText: name });

async function openTab(page: Page, tab: "components" | "presets" | "sources" | "stores", archived = false) {
  await page.goto(`/catalogs?tab=${tab}${archived ? "&archived=1" : ""}`);
  await expect(page.getByRole("heading", { name: "Довідники" })).toBeVisible();
}

async function create(page: Page, tab: "components" | "stores" | "sources", name: string, extra: { threshold?: string } = {}) {
  await openTab(page, tab);
  await page.getByRole("link", { name: "Додати" }).first().click();
  await page.getByLabel("Назва").fill(name);
  if (extra.threshold !== undefined) await page.getByLabel("Поріг «закінчується»").fill(extra.threshold);
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(new RegExp(`/catalogs\\?tab=${tab}`)); // saved: the record exists from here on
}

async function optionsOf(page: Page, label: string): Promise<string[]> {
  return page.getByLabel(label, { exact: true }).locator("option").allTextContents();
}

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }) => signIn(page));
test.afterEach(() => {
  cancelOrdersMadeByTests();
  removeCatalogRecordsMadeByTests();
});

test("AC-62: a preset, a source and a store are created and offered when choosing for new orders and batches", async ({ page }) => {
  await openTab(page, "presets");
  await page.getByRole("link", { name: "Додати" }).first().click();
  await page.getByLabel("Назва").fill("4 кулери й контролер");
  await page.getByRole("button", { name: "Додати рядок" }).click();
  await page.getByRole("button", { name: "Додати рядок" }).click();
  await page.getByLabel("Компонент, рядок 1").selectOption({ label: "Кулер" });
  await page.getByLabel("Кількість, рядок 1").fill("4");
  await page.getByLabel("Компонент, рядок 2").selectOption({ label: "Контролер" });
  await page.getByLabel("Кількість, рядок 2").fill("1");
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(/\/catalogs\?tab=presets/);
  await expect(main(page)).toContainText("4 кулери й контролер");
  await expect(main(page)).toContainText("4 × Кулер, 1 × Контролер");

  await create(page, "sources", "E2E Джерело");
  await expect(record(page, "E2E Джерело")).toBeVisible();
  await create(page, "stores", "E2E Магазин");
  await expect(record(page, "E2E Магазин")).toBeVisible();

  await page.goto("/orders/new");
  expect(await optionsOf(page, "Пресет")).toContain("4 кулери й контролер");
  expect(await optionsOf(page, "Джерело")).toContain("E2E Джерело");
  await page.goto("/stock/batches/new");
  expect(await optionsOf(page, "Магазин")).toContain("E2E Магазин");
});

test("AC-63: an empty name or the name of another active record is refused beside the field, on create and on rename", async ({ page }) => {
  await openTab(page, "stores");
  await page.getByRole("link", { name: "Додати" }).first().click();
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page.getByText(NAME_ERROR)).toBeVisible();
  await page.getByLabel("Назва").fill("Prom"); // taken by the seed store
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page.getByText(NAME_ERROR)).toBeVisible();
  await expect(page).toHaveURL(/\/catalogs\/stores\/new/);

  await create(page, "stores", "E2E Магазин");
  await record(page, "E2E Магазин").first().click();
  await page.getByLabel("Назва").fill("Prom");
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page.getByText(NAME_ERROR)).toBeVisible();
  await page.getByLabel("Назва").fill("E2E Магазин");
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(/\/catalogs\?tab=stores/); // keeping its own name is fine
});

test("AC-38: a threshold that is not a whole number of at least 0 is refused; empty means none", async ({ page }) => {
  // Every attempt starts on a freshly opened form: the same message from the previous attempt must not satisfy the check.
  for (const threshold of ["abc", "-1", "1,5"]) {
    await page.goto("/catalogs/components/new");
    await page.getByLabel("Назва").fill("E2E Компонент");
    await page.getByLabel("Поріг «закінчується»").fill(threshold);
    await page.getByRole("button", { name: "Зберегти" }).click();
    await expect(page.getByText("Поріг має бути цілим числом не меншим за нуль")).toBeVisible();
    await expect(page).toHaveURL(/\/catalogs\/components\/new/);
  }
  await page.goto("/catalogs/components/new");
  await page.getByLabel("Назва").fill("E2E Компонент");
  await page.getByLabel("Поріг «закінчується»").fill("4");
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(page).toHaveURL(/\/catalogs\?tab=components/);
  await expect(main(page).locator("a:visible", { hasText: "E2E Компонент" }).first()).toBeVisible();
  await expect(main(page)).toContainText("поріг 4");

  await record(page, "E2E Компонент").first().click();
  await page.getByLabel("Поріг «закінчується»").fill("");
  await page.getByRole("button", { name: "Зберегти" }).click();
  await expect(main(page)).toContainText("без порога");
});

test("AC-73: a component with stock cannot be archived, and the reason says what to do first", async ({ page }) => {
  await openTab(page, "components");
  await record(page, "Кулер").first().click();
  await page.getByRole("button", { name: "Архівувати" }).click();
  await expect(main(page).getByRole("alert").filter({ hasText: "Спершу залишок компонента має бути нульовим" })).toContainText("прибраний з усіх неархівованих пресетів");
  await expect(main(page).locator('[data-status="archived"]')).toHaveCount(0);
});

test("AC-64 / AC-74: a used record is renamed everywhere, cannot be deleted, and archiving hides it from new choices but keeps it in the old order", async ({ page }) => {
  await create(page, "sources", "E2E Джерело");
  const orderId = makeOrder({ source: "E2E Джерело" });

  // Deleting a used record is refused with the reason.
  await record(page, "E2E Джерело").first().click();
  await page.getByRole("link", { name: "Видалити" }).click();
  await expect(page.getByRole("group", { name: "Видалити запис?" })).toBeVisible();
  await page.getByRole("button", { name: "Так, видалити" }).click();
  await expect(main(page).getByRole("alert").filter({ hasText: "його можна лише архівувати" })).toBeVisible();

  // AC-74: the new name is shown in the old order.
  await page.getByLabel("Назва").fill("E2E Джерело 2");
  await page.getByRole("button", { name: "Зберегти" }).click();
  await page.goto(`/orders/${orderId}`);
  await expect(page.locator("section", { has: page.getByRole("heading", { name: "Деталі", exact: true }) })).toContainText("E2E Джерело 2");

  // AC-64: archived, no longer offered, still in the old order.
  await openTab(page, "sources");
  await record(page, "E2E Джерело 2").first().click();
  await page.getByRole("button", { name: "Архівувати" }).click();
  await expect(page).toHaveURL(/\/catalogs\?tab=sources/);
  await expect(record(page, "E2E Джерело 2")).toHaveCount(0);
  await openTab(page, "sources", true);
  await expect(main(page)).toContainText("E2E Джерело 2");
  await expect(main(page).locator('[data-status="archived"]:visible').first()).toBeVisible();
  await page.goto("/orders/new");
  expect(await optionsOf(page, "Джерело")).not.toContain("E2E Джерело 2");
  await page.goto(`/orders/${orderId}`);
  await expect(page.locator("section", { has: page.getByRole("heading", { name: "Деталі", exact: true }) })).toContainText("E2E Джерело 2");
});

test("confirm-delete: an unused record is deleted only after the confirmation; «Не видаляти» changes nothing", async ({ page }) => {
  await create(page, "stores", "E2E Магазин");
  await record(page, "E2E Магазин").first().click();
  await page.getByRole("link", { name: "Видалити" }).click();
  await page.getByRole("link", { name: "Не видаляти" }).click();
  await expect(page.getByRole("group", { name: "Видалити запис?" })).toHaveCount(0);
  await openTab(page, "stores");
  await expect(record(page, "E2E Магазин")).toBeVisible();

  await record(page, "E2E Магазин").first().click();
  await page.getByRole("link", { name: "Видалити" }).click();
  await page.getByRole("button", { name: "Так, видалити" }).click();
  await expect(page).toHaveURL(/\/catalogs\?tab=stores/);
  await expect(record(page, "E2E Магазин")).toHaveCount(0);
});

test("the catalog screens fit the screen without sideways scrolling", async ({ page }) => {
  for (const path of ["/catalogs", "/catalogs?tab=presets", "/catalogs/presets/new", "/catalogs/components/new"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow, path).toBe(false);
  }
});
