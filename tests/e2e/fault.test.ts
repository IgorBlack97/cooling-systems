import { afterAll, beforeAll, expect, test } from "vitest";
import { type App, startApp } from "./app";
import { see } from "./actions";

// Nothing listens on port 1, so every query fails as it does with Docker stopped.
let app: App;

beforeAll(async () => {
  app = await startApp({ DATABASE_URL: "mysql://cooling:none@127.0.0.1:1/cooling_crm_test" });
});
afterAll(async () => {
  await app.stop();
});

test("an unreachable database is explained with a retry button", async () => {
  const page = await app.open("/orders");

  await see(page.getByText("Не вдалося зв'язатися з базою."));
  expect(await page.getByRole("button", { name: "Спробувати ще раз" }).isVisible()).toBe(true);
});
