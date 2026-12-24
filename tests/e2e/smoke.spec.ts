import { expect, test } from "@playwright/test";

test("without a session the root address leads to the login page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Увійти" })).toBeVisible();
});

test("the availability address answers without a session and shows no data", async ({ request }) => {
  const res = await request.get("/healthz");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ status: "ok", db: "ok" });
});
