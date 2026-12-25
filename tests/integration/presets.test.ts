import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { createPreset, deletePreset, listPresets, updatePreset } from "@/modules/presets";
import { getPool } from "@/shared/db";
import { resetDatabase } from "./fixtures";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

const form = {
  name: "Three coolers",
  weightGrams: "120",
  counts: { cooler: "3", control_board: "1", power_supply: "1", plug: "2", extension_cord: "1" },
};

test("a preset is created, changed and deleted (AC-30)", async () => {
  expect((await createPreset(form)).ok).toBe(true);
  const [created] = await listPresets();
  expect(created).toMatchObject({
    name: "Three coolers",
    weightGrams: "120.00",
    counts: { cooler: 3, control_board: 1, power_supply: 1, plug: 2, extension_cord: 1 },
  });

  // Saving it unchanged is not "already gone".
  expect((await updatePreset(created.id, form)).ok).toBe(true);
  expect((await updatePreset(created.id, { ...form, counts: { ...form.counts, cooler: "4" } })).ok).toBe(true);
  expect(await listPresets()).toMatchObject([{ id: created.id, counts: { cooler: 4 } }]);

  expect((await deletePreset(created.id)).ok).toBe(true);
  expect(await listPresets()).toEqual([]);
});

test("an invalid preset is not stored (AC-30)", async () => {
  const result = await createPreset({ ...form, name: "", counts: { ...form.counts, cooler: "-1" } });

  expect(result).toMatchObject({
    ok: false,
    fieldErrors: { name: expect.any(String), "counts.cooler": expect.any(String) },
  });
  expect(await listPresets()).toEqual([]);
});

test("a preset that is gone is reported, not thrown", async () => {
  expect(await updatePreset(999999, form)).toMatchObject({ ok: false, message: "Цього шаблону вже немає." });
});
