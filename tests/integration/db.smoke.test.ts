import { afterAll, expect, test } from "vitest";
import { getPool } from "@/shared/db";

afterAll(async () => {
  await getPool().end();
});

test("connects to the test database", async () => {
  const [rows] = await getPool().query("SELECT DATABASE() AS name");

  expect(rows).toEqual([{ name: "cooling_crm_test" }]);
});
