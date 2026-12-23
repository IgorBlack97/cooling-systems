import { expect, test } from "@playwright/test";

test("the app boots and renders the home page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("main")).toContainText("Cooling systems CRM");
});
