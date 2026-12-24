import { expect, test, type Page } from "@playwright/test";
import { PERF_PASSWORD } from "./db";

const SAMPLES = 20; // spec: at least 20 measurements per scenario, after a warm-up
const LIMIT_CREATE_MS = 1000;
const LIMIT_DASHBOARD_MS = 2000;

/** Nearest-rank p95. */
export function p95(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(0.95 * sorted.length) - 1];
}

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Логін").fill("owner");
  await page.getByLabel("Пароль").fill(PERF_PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("heading", { name: "Панель керування" })).toBeVisible();
}

test.beforeEach(async ({ page }) => signIn(page));

test(`QG-4: opening the dashboard with 2 000 orders and 500 batches, p95 ≤ ${LIMIT_DASHBOARD_MS} ms`, async ({ page }) => {
  const heading = page.getByRole("heading", { name: "Панель керування" });
  await page.goto("/"); // warm-up
  const times: number[] = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const start = performance.now();
    await page.goto("/", { waitUntil: "load" });
    await expect(heading).toBeVisible();
    times.push(performance.now() - start);
  }
  const result = p95(times);
  console.log(`dashboard: p95 = ${Math.round(result)} ms, max = ${Math.round(Math.max(...times))} ms over ${SAMPLES} openings`);
  expect(result).toBeLessThanOrEqual(LIMIT_DASHBOARD_MS);
});

test(`QG-4: saving a new order, p95 ≤ ${LIMIT_CREATE_MS} ms`, async ({ page }) => {
  const times: number[] = [];
  for (let i = -1; i < SAMPLES; i += 1) {
    // i = -1 is the warm-up
    await page.goto("/orders/new");
    const component = `Perf-${String((i + 1) % 20).padStart(2, "0")}`; // 20 components, 21 rounds with the warm-up
    // What is chosen before the page is hydrated is thrown away, so choose until the kit row has appeared.
    await expect(async () => {
      // Back to the empty choice first: React ignores a change to the value the field already shows.
      await page.getByLabel("Додати компонент").selectOption({ value: "" });
      await page.getByLabel("Додати компонент").selectOption({ label: component });
      await expect(page.getByLabel(`${component}: кількість`)).toHaveValue("1", { timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await page.getByLabel("Сума продажу").fill("500");
    await page.getByLabel("Джерело").selectOption({ label: "Perf Джерело" });
    // The live calculation is not part of saving: wait until it has answered, then time the save itself.
    await expect.poll(async () => (await page.locator("section", { has: page.getByRole("heading", { name: "Розрахунок" }) }).innerText()).replaceAll("\u00a0", " ")).toMatch(/Виплата\s*[1-9]/);
    const start = performance.now();
    await page.getByRole("button", { name: "Зберегти" }).click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    if (i >= 0) times.push(performance.now() - start);
  }
  const result = p95(times);
  console.log(`create order: p95 = ${Math.round(result)} ms, max = ${Math.round(Math.max(...times))} ms over ${SAMPLES} saves`);
  expect(result).toBeLessThanOrEqual(LIMIT_CREATE_MS);
});
