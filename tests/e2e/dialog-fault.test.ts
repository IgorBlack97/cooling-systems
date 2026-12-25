import { afterAll, beforeAll, beforeEach, test } from "vitest";
import { getPool } from "@/shared/db";
import { makeOrder, resetDatabase } from "../integration/fixtures";
import { see } from "./actions";
import { type App, startApp } from "./app";

let app: App;

beforeAll(async () => {
  app = await startApp();
});
beforeEach(resetDatabase);
afterAll(async () => {
  await app.stop();
  await getPool().end();
});

test("a fault is explained inside the open confirmation", async () => {
  const page = await app.open(`/orders/${await makeOrder()}`);
  // The request never reaches the server, as when the application cannot answer.
  await page.route("**/*", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));

  await page.getByRole("button", { name: "Видалити" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Видалити" }).click();

  await see(page.getByRole("dialog").getByText("Не вдалося зв'язатися з базою."));
});
