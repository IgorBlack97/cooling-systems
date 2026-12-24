import { expect, test } from "@playwright/test";
import { PASSWORD } from "./db";

const BLOCK_TEXT = "Вхід заблоковано на 15 хвилин. Спробуйте пізніше";

// The form's own alert; Next also renders an empty route announcer with role="alert".
const formAlert = (page: import("@playwright/test").Page) => page.locator("form").getByRole("alert");

async function signIn(page: import("@playwright/test").Page, login: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Логін").fill(login);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Увійти" }).click();
}

test.describe("AC-01 both accounts see the dashboard", () => {
  for (const login of ["owner", "father"]) {
    test(`${login} signs in and sees the dashboard with the menu`, async ({ page }) => {
      await signIn(page, login, PASSWORD);
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
      // 360 px: the bottom bar; 1 280 px: the side menu. Either way the sections and sign-out are reachable.
      const wide = (page.viewportSize()?.width ?? 0) >= 1280;
      const nav = page.locator(wide ? '[data-nav="side"]' : '[data-nav="bottom"]');
      await expect(nav).toBeVisible();
      await expect(nav.getByRole("link", { name: "Замовлення" })).toBeVisible();
      if (!wide) await nav.getByText("Ще").click();
      await expect(nav.getByRole("button", { name: "Вийти" })).toBeVisible();
    });
  }

  test("signing out ends the session", async ({ page }) => {
    await signIn(page, "owner", PASSWORD);
    await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
    const wide = (page.viewportSize()?.width ?? 0) >= 1280;
    const nav = page.locator(wide ? '[data-nav="side"]' : '[data-nav="bottom"]');
    if (!wide) await nav.getByText("Ще").click();
    await nav.getByRole("button", { name: "Вийти" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("AC-02 a stranger sees no data and no hint", () => {
  for (const path of ["/", "/orders", "/stock", "/payouts"]) {
    test(`${path} without a session leads to the login page`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole("heading", { name: "Панель керування" })).toHaveCount(0);
      await expect(page.getByText("Замовлення")).toHaveCount(0);
    });
  }

  test("a forged cookie is refused by the page itself, not only by the proxy", async ({ request }) => {
    // The proxy lets any request with the cookie through, so a redirect here comes from the session check in the layout.
    const res = await request.get("/", { headers: { cookie: "__Host-session=forged" }, maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(new URL(res.headers().location, "http://localhost").pathname).toBe("/login");
  });

  test("a wrong password and an unknown login show the same general refusal", async ({ page }) => {
    await signIn(page, "owner", "wrong");
    const wrong = await formAlert(page).innerText();
    await signIn(page, "stranger", "wrong");
    const unknown = await formAlert(page).innerText();
    expect(wrong).toBe("Невірний логін або пароль");
    expect(unknown).toBe(wrong);
  });
});

test("AC-03 ten failures block the login with the same text for any login, even with the right password", async ({ page }, testInfo) => {
  const login = `blocked-${testInfo.project.name}`;
  for (let i = 0; i < 10; i++) await signIn(page, login, `wrong-${i}`);
  await signIn(page, login, PASSWORD);
  await expect(formAlert(page)).toHaveText(BLOCK_TEXT);
  await expect(page).toHaveURL(/\/login$/);

  const stranger = `nobody-${testInfo.project.name}`;
  for (let i = 0; i < 10; i++) await signIn(page, stranger, `wrong-${i}`);
  await signIn(page, stranger, "anything");
  await expect(formAlert(page)).toHaveText(BLOCK_TEXT);
});

test("the login page has no horizontal scroll", async ({ page }) => {
  await page.goto("/login");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});
