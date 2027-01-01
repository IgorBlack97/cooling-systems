import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import {
  createBatch,
  deleteBatch,
  getOrderParts,
  listBatches,
  readBatchHistory,
  receiveBatch,
  setBatchWrittenOff,
  updateBatch,
} from "@/modules/inventory";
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
  const refusal = { ok: false, message: "З партії вже взято 13 шт., тому змінити можна лише назву, залишок і трек-номери." };

  test("cannot be edited", async () => {
    const id = await takenBatch();

    expect(await updateBatch(id, { ...form, name: "Other", shop: "Other shop" })).toMatchObject(refusal);
    expect(await listBatches()).toMatchObject([{ name: "Cooler 92", remaining: 27 }]);
  });

  test("can be renamed, while its order keeps the old name", async () => {
    const id = await makeBatch({ remaining: 27 });
    const orderId = await makeOrder();
    await makeOrderPart(orderId, id, { quantity: 13, name: "Cooler 92" });

    expect((await updateBatch(id, { ...form, name: " Cooler 80 " })).ok).toBe(true);

    expect(await listBatches()).toMatchObject([{ name: "Cooler 80", quantity: 40, remaining: 27, correction: 0 }]);
    expect(await getOrderParts(orderId)).toMatchObject([{ name: "Cooler 92", quantity: 13 }]);
  });

  test("cannot lose its name", async () => {
    const id = await takenBatch();

    expect(await updateBatch(id, { ...form, name: " " })).toMatchObject({ ok: false, fieldErrors: { name: "Вкажіть назву" } });
    expect(await listBatches()).toMatchObject([{ name: "Cooler 92" }]);
  });

  test("cannot be deleted", async () => {
    const id = await takenBatch();

    expect(await deleteBatch(id)).toMatchObject(refusal);
    expect(await listBatches()).toHaveLength(1);
  });

  test("still accepts a stock correction (AC-28)", async () => {
    const id = await takenBatch();

    expect((await updateBatch(id, { ...form, remaining: "10" })).ok).toBe(true);
    expect(await listBatches()).toMatchObject([{ quantity: 40, remaining: 10, correction: -17 }]);
  });
});

test("a batch is written off and put back with its stock (AC-36)", async () => {
  const id = await makeBatch({ remaining: 27, correction: -2 });

  expect((await setBatchWrittenOff(id, true)).ok).toBe(true);
  expect(await listBatches()).toMatchObject([{ remaining: 27, correction: -2, writtenOffAt: expect.any(Date) }]);

  expect(await updateBatch(id, { ...form, name: "Other" })).toMatchObject({ ok: false });

  expect((await setBatchWrittenOff(id, false)).ok).toBe(true);
  expect(await listBatches()).toMatchObject([{ remaining: 27, correction: -2, writtenOffAt: null }]);
});

test("an ordered batch waits until it is received, once (AC-38)", async () => {
  await createBatch({ ...form, received: false });
  const [{ id }] = await listBatches();
  expect(await listBatches()).toMatchObject([{ remaining: 40, receivedAt: null }]);

  // An edit that says nothing about the state leaves it.
  expect((await updateBatch(id, { ...form, name: "Cooler 80" })).ok).toBe(true);
  expect(await listBatches()).toMatchObject([{ name: "Cooler 80", receivedAt: null }]);

  expect((await receiveBatch(id)).ok).toBe(true);
  expect((await receiveBatch(id)).ok).toBe(true);
  expect(await listBatches()).toMatchObject([{ remaining: 40, receivedAt: expect.any(Date) }]);
  expect((await readBatchHistory(id)).filter(({ changes }) => changes.some(({ field }) => field === "received"))).toMatchObject([
    { kind: "edited", changes: [{ field: "received", from: false, to: true }] },
  ]);

  expect((await updateBatch(id, { ...form, received: false })).ok).toBe(true);
  expect(await listBatches()).toMatchObject([{ receivedAt: null }]);
});

test("a batch that orders took from cannot go back on the way, and a written-off one cannot arrive (AC-38)", async () => {
  const taken = await makeBatch({ remaining: 39 });
  await makeOrderPart(await makeOrder(), taken);
  expect(await updateBatch(taken, { ...form, received: false })).toMatchObject({ ok: false });

  const lost = await makeBatch({ received_at: null });
  await setBatchWrittenOff(lost, true);
  expect(await receiveBatch(lost)).toMatchObject({ ok: false });
  await setBatchWrittenOff(lost, false);
  expect((await listBatches()).find(({ id }) => id === lost)).toMatchObject({ receivedAt: null, writtenOffAt: null });
});

test("tracking numbers are stored in order and can change while orders hold the units (AC-40)", async () => {
  await createBatch({ ...form, trackingNumbers: ["LP1", "", "LP2"] });
  const [{ id }] = await listBatches();
  expect(await listBatches()).toMatchObject([{ trackingNumbers: ["LP1", "LP2"] }]);

  await makeOrderPart(await makeOrder(), id);
  expect((await updateBatch(id, { ...form, trackingNumbers: ["LP2"] })).ok).toBe(true);
  expect(await listBatches()).toMatchObject([{ trackingNumbers: ["LP2"] }]);
  expect((await readBatchHistory(id))[0]).toMatchObject({
    kind: "edited",
    changes: [{ field: "trackingNumbers", from: ["LP1", "LP2"], to: ["LP2"] }],
  });

  // An edit that says nothing about the parcels keeps them.
  expect((await updateBatch(id, { ...form, name: "Cooler 80" })).ok).toBe(true);
  expect(await listBatches()).toMatchObject([{ name: "Cooler 80", trackingNumbers: ["LP2"] }]);
});

test("a wrong stock is not stored (AC-29)", async () => {
  const id = await makeBatch();

  const result = await updateBatch(id, { ...form, remaining: "1,5" });

  expect(result).toMatchObject({ ok: false, fieldErrors: { remaining: "Залишок — ціле число від 0" } });
  expect(await listBatches()).toMatchObject([{ remaining: 40 }]);
});

test("a batch that is gone is reported, not thrown", async () => {
  const gone = { ok: false, message: "Цієї партії вже немає." };

  expect(await updateBatch(999999, form)).toMatchObject(gone);
  expect(await setBatchWrittenOff(999999, true)).toMatchObject(gone);
  expect(await deleteBatch(999999)).toMatchObject(gone);
});

test("the stock list reports the units held by live orders", async () => {
  const id = await makeBatch({ remaining: 27 });
  await makeOrderPart(await makeOrder(), id, { quantity: 13 });
  await makeOrderPart(await makeOrder(), id, { quantity: 5, returned_at: new Date() });

  expect(await listBatches()).toMatchObject([{ taken: 13 }]);
});

test("an edit that names no stock keeps what orders took meanwhile", async () => {
  const id = await makeBatch({ remaining: 27 });
  await makeOrderPart(await makeOrder(), id, { quantity: 13 });

  expect((await updateBatch(id, { ...form, name: "Cooler 80", remaining: undefined })).ok).toBe(true);

  expect(await listBatches()).toMatchObject([{ name: "Cooler 80", remaining: 27, correction: 0 }]);
});

test("the history tells what the owner did to a batch, and nothing for what changed nothing (AC-37)", async () => {
  await createBatch(form);
  const [{ id }] = await listBatches();
  await updateBatch(id, form);
  await updateBatch(id, { ...form, shop: "", quantity: "0" });
  await updateBatch(id, { ...form, name: "Cooler 80", remaining: "38" });
  await setBatchWrittenOff(id, true);
  await setBatchWrittenOff(id, true);
  await setBatchWrittenOff(id, false);

  expect((await readBatchHistory(id)).reverse()).toMatchObject([
    { kind: "created", quantity: 40, actor: null, changes: [] },
    {
      kind: "edited",
      quantity: null,
      changes: [
        { field: "name", from: "Cooler 92", to: "Cooler 80" },
        { field: "remaining", from: 40, to: 38 },
      ],
    },
    { kind: "written_off", quantity: 38 },
    { kind: "restored", quantity: 38 },
  ]);

  expect((await deleteBatch(id)).ok).toBe(true);
  expect(await readBatchHistory(id)).toEqual([]);
});
