import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { countTones, getDebt, listOrders } from "@/modules/orders";
import { getPool } from "@/shared/db";
import { makeOrder, resetDatabase } from "./fixtures";

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

test("the debt is zero without unpaid orders", async () => {
  expect(await getDebt()).toEqual({ active: "0.00", expected: "0.00" });
});

test("sums the effective amounts of unpaid live orders (AC-21)", async () => {
  await makeOrder({ contractor_auto_amount: "596.00" });
  await makeOrder({ contractor_auto_amount: "999.00", contractor_manual_amount: "300.00", status: "done" });
  await makeOrder({ contractor_auto_amount: "-40.00" });
  await makeOrder({ contractor_auto_amount: "260.00", paid_at: new Date() });
  await makeOrder({ contractor_auto_amount: "70.00", deleted_at: new Date() });
  await makeOrder({ contractor_auto_amount: "0.00", status: "cancelled" });

  expect(await getDebt()).toEqual({ active: "300.00", expected: "556.00" });
});

test("the orders in work are the accepted and the shipped ones", async () => {
  const accepted = await makeOrder();
  const shipped = await makeOrder({ status: "shipped" });
  await makeOrder({ status: "done" });
  await makeOrder({ status: "cancelled" });

  expect((await listOrders({ status: "in_work" })).map((order) => order.id)).toEqual([shipped, accepted]);
});

test("a tracking number is found whether it is typed with spaces or without", async () => {
  const plain = await makeOrder({ ttn: "20450000000000" });
  const spaced = await makeOrder({ ttn: "0 5000 0000 0000" });
  // As copied from a web page.
  const unbroken = await makeOrder({ ttn: "20\u00a04500\u00a00000\u00a00001" });
  const found = async (search: string) => (await listOrders({ search })).map((order) => order.id);

  expect(await found("20 4500 0000 0000")).toEqual([plain]);
  expect(await found("0500000000000")).toEqual([spaced]);
  expect(await found("20450000000001")).toEqual([unbroken]);
});

test("counts live orders by colour", async () => {
  expect(await countTones()).toEqual({ waiting: 0, shipped: 0, done: 0, paid: 0, cancelled: 0 });
  await makeOrder();
  await makeOrder({ status: "shipped" });
  await makeOrder({ status: "shipped", paid_at: new Date() });
  await makeOrder({ status: "done" });
  await makeOrder({ status: "done", paid_at: new Date() });
  await makeOrder({ status: "cancelled" });
  await makeOrder({ status: "done", deleted_at: new Date() });

  expect(await countTones()).toEqual({ waiting: 1, shipped: 2, done: 1, paid: 1, cancelled: 1 });
});

describe("the date of an order near midnight", () => {
  const shown = async () => (await listOrders({}))[0].createdAt;
  // Kyiv is ahead of UTC, so a wrong time zone in the pool moves the date.
  beforeEach(() => void vi.stubEnv("TZ", "Europe/Kyiv"));
  afterEach(() => void vi.unstubAllEnvs());

  test("is read from the database as UTC and shown in the local time zone", async () => {
    await makeOrder({ created_at: "2026-12-31 22:30:00" });

    const createdAt = await shown();

    expect(createdAt.toISOString()).toBe("2026-12-31T22:30:00.000Z");
    expect(new Intl.DateTimeFormat("uk-UA", { day: "2-digit", month: "2-digit" }).format(createdAt)).toBe("01.01");
  });

  test("is the current moment for a new order", async () => {
    await makeOrder();

    expect(Math.abs((await shown()).getTime() - Date.now())).toBeLessThan(60_000);
  });
});

describe("search and filters (AC-24)", () => {
  async function seed() {
    return {
      first: await makeOrder({ ttn: "2045-AAA", customer_name: "Test Olena" }),
      paid: await makeOrder({ ttn: "2045-BBB", customer_name: "Test Ivan", status: "done", paid_at: new Date() }),
      cancelled: await makeOrder({ ttn: "100%", customer_name: null, status: "cancelled" }),
      deleted: await makeOrder({ ttn: "2045-CCC", deleted_at: new Date() }),
    };
  }
  const ids = async (filters: Parameters<typeof listOrders>[0]) => (await listOrders(filters)).map((order) => order.id);

  test("lists live orders, newest first", async () => {
    const { first, paid, cancelled } = await seed();

    expect(await ids({})).toEqual([cancelled, paid, first]);
  });

  test("searches a part of the TTN or of the customer name", async () => {
    const { first, paid } = await seed();

    expect(await ids({ search: "aaa" })).toEqual([first]);
    expect(await ids({ search: "ivan" })).toEqual([paid]);
    expect(await ids({ search: "nothing" })).toEqual([]);
  });

  test("treats % and _ as plain characters", async () => {
    const { cancelled } = await seed();

    expect(await ids({ search: "%" })).toEqual([cancelled]);
    expect(await ids({ search: "_" })).toEqual([]);
  });

  test("filters by status and payment", async () => {
    const { first, paid, cancelled } = await seed();

    expect(await ids({ status: "done" })).toEqual([paid]);
    expect(await ids({ paid: "paid" })).toEqual([paid]);
    // Cancelled orders are not owed for, so neither payment filter lists them (AC-27).
    expect(await ids({ paid: "unpaid" })).toEqual([first]);
    expect(await ids({ status: "cancelled" })).toEqual([cancelled]);
  });

  test("leaves a paid and then cancelled order out of the paid ones (AC-27)", async () => {
    await makeOrder({ status: "cancelled", paid_at: new Date() });

    expect(await ids({ paid: "paid" })).toEqual([]);
  });

  test("shows only deleted orders on request", async () => {
    const { deleted } = await seed();

    expect(await ids({ deleted: true })).toEqual([deleted]);
  });
});
