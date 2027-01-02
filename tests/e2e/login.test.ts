import { afterAll, beforeAll, expect, test } from "vitest";
import { getPool } from "@/shared/db";
import { makeOrder, resetDatabase } from "../integration/fixtures";
import { type App, startApp } from "./app";
import { fill, see, waitFor } from "./actions";

const PASSWORD = "correct horse battery";

let app: App;

beforeAll(async () => {
  await resetDatabase();
  app = await startApp({
    PUBLIC_HOST: "127.0.0.1:4888",
    SESSION_KEY: "e2e-key",
    USERS: JSON.stringify([{ login: "Підрядник", password: PASSWORD, name: "Майстерня" }]),
  });
});
afterAll(async () => {
  await app.stop();
  await getPool().end();
});

test("signs in, saves with a server action and signs out", async () => {
  const page = await app.open("/orders");
  await see(page.getByRole("heading", { name: "cooling-crm" }));
  expect(await page.getByRole("navigation").count()).toBe(0);

  await fill(page, { Логін: "підрядник", Пароль: "wrong" });
  await page.getByRole("button", { name: "Увійти" }).click();
  await see(page.getByText("Неправильний логін або пароль."));

  await fill(page, { Логін: "підрядник", Пароль: PASSWORD });
  await page.getByRole("button", { name: "Увійти" }).click();
  await page.waitForURL("**/orders");
  const [cookie] = await page.context().cookies();
  expect(cookie.expires * 1000).toBeGreaterThan(Date.now() + 399 * 24 * 60 * 60 * 1000);

  const id = await makeOrder();
  await page.goto(`/orders/${id}`);
  await page.getByRole("combobox", { name: `Стан замовлення ${id}` }).click();
  await page.getByRole("option", { name: "Відправлене" }).click();
  const history = page.getByRole("region", { name: "Історія змін" });
  await see(history.getByText("Позначено як «Відправлене»"));
  await see(history.getByText("Майстерня · "));

  await page.getByRole("link", { name: "Налаштування" }).click();
  await see(page.getByText("Ви увійшли як Майстерня"));
  await page.getByRole("button", { name: "Зберегти" }).click();
  await see(page.getByText("Збережено."));

  await page.getByRole("button", { name: "Вийти" }).click();
  await page.waitForURL("**/login");
  await page.goto("/orders");
  expect(new URL(page.url()).pathname).toBe("/login");
});

test("a session that ended is named, and what was typed can be saved after signing in again", async () => {
  const page = await app.open("/login");
  const signIn = async (tab: typeof page) => {
    await fill(tab, { Логін: "підрядник", Пароль: PASSWORD });
    await tab.getByRole("button", { name: "Увійти" }).click();
    await tab.waitForURL("**/orders");
  };
  await signIn(page);
  await page.goto("/orders/new");
  await fill(page, { "ТТН*": "TEST-SESSION", "Вага, г*": "120", "Ціна продажу, грн*": "1600" });

  await page.context().clearCookies();
  await page.getByRole("button", { name: "Зберегти" }).click();
  await see(page.getByText("Сесія завершилась."));
  expect(await page.getByText("Docker").count()).toBe(0);

  const opened = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Увійдіть знову" }).click();
  await signIn(await opened);

  await page.getByRole("button", { name: "Зберегти" }).click();
  await page.waitForURL("**/orders");
  await waitFor(async () => (await page.getByText("TEST-SESSION").count()) > 0);
});
