import { expect, test, type Page } from "@playwright/test";
import { cancelOrdersMadeByTests } from "./cleanup";
import { PASSWORD } from "./db";
import { makeOrder } from "./fixtures";

const clean = (s: string) => s.replaceAll("\u00a0", " ");
const main = (page: Page) => page.locator("main");

// Every screen of the system, with an id that exists nowhere: a stranger must learn nothing from any of them.
const SCREENS = [
  "/",
  "/stock",
  "/stock/batches/new",
  "/stock/batches/00000000-0000-7000-8000-000000000000",
  "/orders",
  "/orders/new",
  "/orders/00000000-0000-7000-8000-000000000000",
  "/payouts",
  "/settings",
  "/catalogs",
  "/catalogs/components/new",
  "/catalogs/presets/00000000-0000-7000-8000-000000000000",
];

/** Names of every button and link on the page, read again until they stop changing (a screen streams in behind its loading state). */
async function controlsOf(page: Page): Promise<string> {
  const read = async () => (await page.getByRole("button").allInnerTexts()).concat(await page.getByRole("link").allInnerTexts()).sort().join("|");
  let previous = await read();
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await page.waitForTimeout(250);
    const current = await read();
    if (current === previous) return current;
    previous = current;
  }
  return previous;
}

test.describe("AC-02: a stranger gets no data from any screen", () => {
  for (const path of SCREENS) {
    test(`${path} without a session leads to the login page and shows nothing`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole("button", { name: "Увійти" })).toBeVisible();
      await expect(page.locator("nav")).toHaveCount(0); // no menu of the system either
    });

    test(`${path} with a forged session is refused by the page itself`, async ({ request }) => {
      const res = await request.get(path, { headers: { cookie: "__Host-session=forged" }, maxRedirects: 0 });
      expect(res.status()).toBe(307);
      expect(new URL(res.headers().location, "http://localhost").pathname).toBe("/login");
      expect(await res.text()).not.toContain("Кулер"); // not a byte of the data
    });
  }

  test("an existing order and a missing one look the same to a stranger", async ({ request }) => {
    const real = makeOrder();
    try {
      const a = await request.get(`/orders/${real}`, { maxRedirects: 0 });
      const b = await request.get("/orders/00000000-0000-7000-8000-000000000000", { maxRedirects: 0 });
      expect([a.status(), a.headers().location]).toEqual([b.status(), b.headers().location]);
    } finally {
      cancelOrdersMadeByTests();
    }
  });
});

test.describe("AC-04: there are two accounts and they can do exactly the same", () => {
  test.describe.configure({ mode: "serial" });
  test.afterEach(() => {
    cancelOrdersMadeByTests();
  });

  for (const login of ["owner", "father"]) {
    test(`${login} creates an order, marks it paid and gives its payout`, async ({ page }) => {
      await page.goto("/login");
      await page.getByLabel("Логін").fill(login);
      await page.getByLabel("Пароль").fill(PASSWORD);
      await page.getByRole("button", { name: "Увійти" }).click();
      await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();

      await page.goto("/orders/new");
      await page.getByLabel("Додати компонент").selectOption({ label: "Контролер" });
      await page.getByLabel("Сума продажу").fill("500");
      await page.getByLabel("Джерело").selectOption({ label: "ОЛХ" });
      await page.getByRole("button", { name: "Зберегти" }).click();
      await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
      const number = (await page.getByRole("heading", { level: 1 }).innerText()).replace("#", "");

      await page.getByRole("button", { name: "Відмітити оплачено" }).click();
      await expect(main(page).locator('[data-status="paid"]').first()).toBeVisible();

      await page.goto("/payouts");
      const row = page.locator("main tr:visible, main li:visible").filter({ hasText: new RegExp(`#${number}(?!\\d)`) });
      await row.getByRole("button", { name: "Віддано" }).click();
      await expect(row.locator('[data-status="given"]')).toBeVisible();
      await expect(row.locator('[data-status="not_given"]')).toHaveCount(0);
      expect(clean(await row.innerText())).toContain("165,00 ₴"); // 500 × 0,93 − 200 − 100
    });
  }

  test("neither account has a screen or a button the other lacks", async ({ browser }) => {
    const seen: Record<string, string[]> = {};
    for (const login of ["owner", "father"]) {
      const context = await browser.newContext();
      const page = await context.newPage();
      try {
        await page.goto("/login");
        await page.getByLabel("Логін").fill(login);
        await page.getByLabel("Пароль").fill(PASSWORD);
        await page.getByRole("button", { name: "Увійти" }).click();
        await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
        const found: string[] = [];
        for (const path of ["/", "/stock", "/orders", "/payouts", "/settings", "/catalogs"]) {
          await page.goto(path);
          found.push(`${path}: ${await controlsOf(page)}`);
        }
        seen[login] = found;
      } finally {
        await context.close();
      }
    }
    expect(seen.father).toEqual(seen.owner);
  });
});
