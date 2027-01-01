import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { createBatch, deleteBatch, getOrderParts, listBatches, renameBatch, setBatchWrittenOff, setRemaining, updateBatch } from "@/modules/inventory";
import { getPool } from "@/shared/db";
import { makeBatch, makeOrder, makeOrderPart, resetDatabase } from "./fixtures";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

const form = {
  kind: "cooler",
  name: "Cooler 92",
  shop: "Test shop",
  quantity: "40",
  priceMode: "total",
  priceAmount: "5213,00",
};

test("a new batch is stored with a full stock (AC-01)", async () => {
  expect((await createBatch(form)).ok).toBe(true);

  expect(await listBatches()).toMatchObject([
    { name: "Cooler 92", quantity: 40, remaining: 40, correction: 0, priceAmount: "5213.00" },
  ]);
});

test("an invalid batch is not stored (AC-03)", async () => {
  const result = await createBatch({ ...form, name: "", quantity: "0" });

  expect(result).toMatchObject({
    ok: false,
    fieldErrors: { name: expect.any(String), quantity: expect.any(String) },
  });
  expect(await listBatches()).toEqual([]);
});

describe("an untouched batch (AC-05)", () => {
  test("can be edited, which resets the stock and the correction", async () => {
    const id = await makeBatch({ remaining: 50, correction: 10 });

    expect((await updateBatch(id, { ...form, name: "Cooler 80", quantity: "10" })).ok).toBe(true);

    expect(await listBatches()).toMatchObject([{ name: "Cooler 80", quantity: 10, remaining: 10, correction: 0 }]);
  });

  test("keeps a corrected stock while the bought quantity stays", async () => {
    const id = await makeBatch({ remaining: 38, correction: -2 });

    expect((await updateBatch(id, { ...form, shop: "Other shop" })).ok).toBe(true);

    expect(await listBatches()).toMatchObject([{ shop: "Other shop", quantity: 40, remaining: 38, correction: -2 }]);
  });

  test("can be deleted", async () => {
    const id = await makeBatch();

    expect((await deleteBatch(id)).ok).toBe(true);
    expect(await listBatches()).toEqual([]);
  });

  test("is untouched again once its parts were returned", async () => {
    const id = await makeBatch();
    await makeOrderPart(await makeOrder(), id, { returned_at: new Date() });

    expect((await deleteBatch(id)).ok).toBe(true);
  });
});

describe("a batch with taken units (AC-06)", () => {
  async function takenBatch() {
    const id = await makeBatch({ remaining: 27 });
    await makeOrderPart(await makeOrder(), id, { quantity: 13 });
    return id;
  }
  const refusal = { ok: false, message: "З партії вже взято 13 шт., тому змінити можна лише назву й залишок." };

  test("cannot be edited", async () => {
    const id = await takenBatch();

    expect(await updateBatch(id, { ...form, name: "Other" })).toMatchObject(refusal);
    expect(await listBatches()).toMatchObject([{ name: "Cooler 92", remaining: 27 }]);
  });

  test("can be renamed, while its order keeps the old name", async () => {
    const id = await makeBatch({ remaining: 27 });
    const orderId = await makeOrder();
    await makeOrderPart(orderId, id, { quantity: 13, name: "Cooler 92" });

    expect((await renameBatch(id, { ...form, name: " Cooler 80 ", quantity: "1" })).ok).toBe(true);

    expect(await listBatches()).toMatchObject([{ name: "Cooler 80", quantity: 40, remaining: 27, correction: 0 }]);
    expect(await getOrderParts(orderId)).toMatchObject([{ name: "Cooler 92", quantity: 13 }]);
  });

  test("cannot lose its name", async () => {
    const id = await takenBatch();

    expect(await renameBatch(id, { name: " " })).toMatchObject({ ok: false, fieldErrors: { name: "Вкажіть назву" } });
    expect(await listBatches()).toMatchObject([{ name: "Cooler 92" }]);
  });

  test("cannot be deleted", async () => {
    const id = await takenBatch();

    expect(await deleteBatch(id)).toMatchObject(refusal);
    expect(await listBatches()).toHaveLength(1);
  });

  test("still accepts a stock correction (AC-28)", async () => {
    const id = await takenBatch();

    expect((await setRemaining(id, { remaining: "10" })).ok).toBe(true);
    expect(await listBatches()).toMatchObject([{ quantity: 40, remaining: 10, correction: -17 }]);
  });
});

test("a batch is written off and put back with its stock (AC-36)", async () => {
  const id = await makeBatch({ remaining: 27, correction: -2 });

  expect((await setBatchWrittenOff(id, true)).ok).toBe(true);
  expect(await listBatches()).toMatchObject([{ remaining: 27, correction: -2, writtenOffAt: expect.any(Date) }]);

  expect((await setBatchWrittenOff(id, false)).ok).toBe(true);
  expect(await listBatches()).toMatchObject([{ remaining: 27, correction: -2, writtenOffAt: null }]);
});

test("a wrong stock is not stored (AC-29)", async () => {
  const id = await makeBatch();

  const result = await setRemaining(id, { remaining: "1,5" });

  expect(result).toMatchObject({ ok: false, fieldErrors: { remaining: "Залишок — ціле число від 0" } });
  expect(await listBatches()).toMatchObject([{ remaining: 40 }]);
});

test("a batch that is gone is reported, not thrown", async () => {
  const gone = { ok: false, message: "Цієї партії вже немає." };

  expect(await updateBatch(999999, form)).toMatchObject(gone);
  expect(await renameBatch(999999, form)).toMatchObject(gone);
  expect(await setBatchWrittenOff(999999, true)).toMatchObject(gone);
  expect(await deleteBatch(999999)).toMatchObject(gone);
  expect(await setRemaining(999999, { remaining: "1" })).toMatchObject(gone);
});

test("the stock list reports the units held by live orders", async () => {
  const id = await makeBatch({ remaining: 27 });
  await makeOrderPart(await makeOrder(), id, { quantity: 13 });
  await makeOrderPart(await makeOrder(), id, { quantity: 5, returned_at: new Date() });

  expect(await listBatches()).toMatchObject([{ taken: 13 }]);
});
