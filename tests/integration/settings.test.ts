import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { getSettings, saveSettings } from "@/modules/settings";
import { getPool } from "@/shared/db";
import { resetDatabase } from "./fixtures";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

test("saves new rates (AC-22)", async () => {
  const result = await saveSettings({ gramPrice: "0,75", taxPercent: "9", ownerFeePerKit: "120" });

  expect(result.ok).toBe(true);
  expect(await getSettings()).toEqual({ gramPrice: "0.7500", taxPercent: "9.00", ownerFeePerKit: "120.00" });
});

test("keeps the old rates when a value is out of range (AC-23)", async () => {
  const result = await saveSettings({ gramPrice: "0,75", taxPercent: "101", ownerFeePerKit: "120" });

  expect(result).toMatchObject({ ok: false, fieldErrors: { taxPercent: "Податок — від 0 до 100%" } });
  expect(await getSettings()).toEqual({ gramPrice: "0.6000", taxPercent: "7.00", ownerFeePerKit: "100.00" });
});
