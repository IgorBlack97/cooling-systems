import type { Locator, Page } from "playwright";

// Waits for the element instead of asserting on the first frame.
export const see = (locator: Locator) => locator.first().waitFor({ state: "visible" });

// Opens a section of the stock page.
export const expand = (page: Page, kind: string) =>
  page.getByRole("button", { name: `${kind} — разом`, expanded: false }).click();

export async function fill(page: Page, fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) await page.getByLabel(label, { exact: true }).fill(value);
}

export async function waitFor(check: () => Promise<boolean>) {
  const deadline = Date.now() + 5_000;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error("The expected state did not appear in 5 seconds");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
