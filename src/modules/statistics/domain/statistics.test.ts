import { expect, test } from "vitest";
import { dayOf, FIRST_MONTHLY_YEAR, inMonth, inYear, parseTab } from "./period";
import { axisTicks } from "./scale";
import {
  bestMonth, changePercent, compareYears, type Facts, flowTotal, listYears, stockNow, summarize, summarizeMonths, toLedger,
} from "./statistics";

type Order = Facts["orders"][number];
type Part = Facts["parts"][number];
type Batch = Facts["batches"][number];

let nextId = 1;
const order = (values: Partial<Order> = {}): Order => ({
  id: nextId++,
  cancelled: false,
  source: "olx",
  kitCount: 1,
  weightGrams: "120.00",
  gramPrice: "0.6000",
  salePrice: "1600.00",
  extraCost: "0.00",
  cost: "792.00",
  afterTax: "1488.00",
  margin: "696.00",
  contractor: "596.00",
  createdAt: new Date("2027-01-15T10:00:00Z"),
  paidAt: null,
  shippedAt: null,
  doneAt: null,
  ...values,
});
const part = (orderId: number, values: Partial<Part> = {}): Part => ({
  orderId, kind: "cooler", priceMode: "unit", priceAmount: "130.00", batchQuantity: 40, quantity: 3, ...values,
});
const batch = (values: Partial<Batch> = {}): Batch => ({
  kind: "cooler", priceMode: "total", priceAmount: "100.00", quantity: 3, remaining: 3, receivedAt: new Date("2027-01-02T10:00:00Z"), writtenOffAt: null,
  createdAt: new Date("2027-01-02T10:00:00Z"), ...values,
});
const ledger = (facts: Partial<Facts>) => toLedger({ orders: [], parts: [], batches: [], ...facts });

test("a day belongs to the calendar of Kyiv, in winter and in summer", () => {
  expect(dayOf(new Date("2026-12-31T21:59:59Z"))).toBe("2026-12-31");
  expect(dayOf(new Date("2026-12-31T22:00:00Z"))).toBe("2027-01-01");
  expect(dayOf(new Date("2027-06-30T21:00:00Z"))).toBe("2027-07-01");
});

test("adds up the money and the averages of a period", () => {
  const summary = summarize(
    ledger({ orders: [order(), order({ kitCount: 2, salePrice: "3000.50", afterTax: "3000.50", source: null })] }),
    inYear(2027),
  );

  expect(summary).toMatchObject({
    orders: 2, kits: 3, sale: "4600.50", averageCheck: "2300.25", kitPrice: "1533.50", cost: "1584.00",
    tax: "112.00", margin: "1392.00", marginPercent: 87.9, kitMargin: "464.00", contractor: "1192.00", owner: "200.00",
    grams: "240", printing: "144.00",
  });
  expect(summary.sources.map(({ source, orders }) => [source, orders])).toEqual([["olx", 1], [null, 1]]);
});

test("a cancelled order is only counted", () => {
  const cancelled = order({ cancelled: true, salePrice: "0.00", margin: "0.00", paidAt: new Date("2027-01-20") });
  const summary = summarize(ledger({ orders: [order(), order(), order(), cancelled] }), inYear(2027));

  expect(summary).toMatchObject({ orders: 3, kits: 3, cancelled: 1, cancelledPercent: 25, grams: "360", paid: "0.00" });
});

test("an empty period has nothing to divide", () => {
  expect(summarize(ledger({}), inYear(2027))).toMatchObject({
    orders: 0, sale: "0.00", averageCheck: null, kitPrice: null, marginPercent: null, cancelledPercent: null,
    daysToShip: null, sources: [], coolers: [],
  });
});

test("a payment counts in its own month and not in the month of the order", () => {
  const facts = ledger({ orders: [order({ paidAt: new Date("2027-02-03T10:00:00Z") })] });

  expect(summarize(facts, inMonth(2027, 1))).toMatchObject({ contractor: "596.00", paid: "0.00" });
  expect(summarize(facts, inMonth(2027, 2))).toMatchObject({ contractor: "0.00", paid: "596.00" });
});

test("tells the kits apart by their parts", () => {
  const [pair, mixed, bare] = [order({ kitCount: 2 }), order({ kitCount: 2 }), order()];
  const summary = summarize(
    ledger({
      orders: [pair, mixed, bare],
      parts: [
        // Two batches of one kind, and a spare power supply.
        part(pair.id, { quantity: 4 }), part(pair.id, { quantity: 2 }), part(pair.id, { kind: "power_supply", quantity: 3 }),
        part(mixed.id, { quantity: 5 }), part(mixed.id, { kind: "control_board", quantity: 1 }),
      ],
    }),
    inYear(2027),
  );

  expect(summary.kitsWith).toEqual({ power_supply: 2, control_board: 1 });
  expect(summary.coolers).toEqual([{ perKit: 0, kits: 1 }, { perKit: 3, kits: 2 }, { perKit: null, kits: 2 }]);
});

test("adds up bought and used parts without rounding the price of a unit", () => {
  const one = order();
  const summary = summarize(
    ledger({
      orders: [one],
      parts: [part(one.id, { priceMode: "total", priceAmount: "100.00", batchQuantity: 3, quantity: 1 }),
        part(one.id, { priceMode: "total", priceAmount: "100.00", batchQuantity: 3, quantity: 2 })],
      batches: [batch(), batch({ createdAt: new Date("2026-12-01") })],
    }),
    inYear(2027),
  );

  expect(summary.used.cooler).toEqual({ quantity: 3, amount: "100.00" });
  expect(summary.bought.cooler).toEqual({ quantity: 3, amount: "100.00" });
  expect(summary.partsCost).toBe("100.00");
});

test("averages the days of the orders whose dates are known", () => {
  const summary = summarize(
    ledger({
      orders: [
        order({ shippedAt: new Date("2027-01-16T10:00:00Z"), doneAt: new Date("2027-01-19T10:00:00Z") }),
        order({ shippedAt: new Date("2027-01-17T10:00:00Z") }),
        order(),
      ],
    }),
    inYear(2027),
  );

  expect(summary).toMatchObject({ daysToShip: 1.5, daysToDone: 4 });
});

test("lists the months that have begun and finds the best one", () => {
  const facts = ledger({ orders: [order(), order({ createdAt: new Date("2027-02-10"), salePrice: "1700.00" })] });
  const months = summarizeMonths(facts, 2027, "2027-03-05");

  expect(months.map(({ orders }) => orders)).toEqual([1, 1, 0]);
  expect(bestMonth(months)).toBe(1);
  expect(bestMonth(months.slice(0, 1))).toBeNull();
  expect(summarizeMonths(facts, 2027, "2028-01-01")).toHaveLength(12);
});

test("the current year is listed before its first order", () => {
  expect(listYears(ledger({ orders: [order({ createdAt: new Date("2026-12-01") })] }), "2027-01-01")).toEqual([2027, 2026]);
});

test("a running year is compared only with the same part of a year that has dates", () => {
  const on = (day: string) => order({ createdAt: new Date(`${day}T10:00:00Z`) });
  const facts = ledger({ orders: [on("2026-12-01"), on("2027-03-01"), on("2027-03-02"), on("2028-01-10")] });

  const [running, full, first] = compareYears(facts, "2028-03-01");
  expect([running.year, running.before?.orders]).toEqual([2028, 1]);
  expect([full.year, full.before?.orders]).toEqual([2027, 1]);
  expect(first.before).toBeNull();
  // The year before has no real dates.
  expect(compareYears(facts, "2027-06-01").find(({ year }) => year === 2027)?.before).toBeNull();
});

test("the stock lasts by the average of full months only", () => {
  const [january, february, march] = ["2027-01-10", "2027-02-10", "2027-03-03"].map((day) => order({ createdAt: new Date(day) }));
  const facts = ledger({
    orders: [january, february, march],
    parts: [part(january.id, { quantity: 1 }), part(february.id, { quantity: 3 }), part(march.id, { quantity: 50 })],
    batches: [batch()],
  });

  expect(stockNow(facts, "2027-03-05")[0]).toEqual({ kind: "cooler", remaining: 3, value: "100.00", monthsLeft: 1.5 });
  expect(stockNow(facts, `${FIRST_MONTHLY_YEAR}-01-20`)[0].monthsLeft).toBeNull();
});

test("a written-off batch is a purchase but not stock", () => {
  const facts = ledger({ batches: [batch(), batch({ writtenOffAt: new Date("2027-02-01T10:00:00Z") })] });

  expect(stockNow(facts, "2027-03-05")[0]).toMatchObject({ remaining: 3, value: "100.00" });
  expect(summarize(facts, inYear(2027)).bought.cooler).toEqual({ quantity: 6, amount: "200.00" });
});

test("a batch on the way is a purchase but not stock", () => {
  const facts = ledger({ batches: [batch(), batch({ receivedAt: null })] });

  expect(stockNow(facts, "2027-03-05")[0]).toMatchObject({ remaining: 3, value: "100.00" });
  expect(summarize(facts, inYear(2027)).bought.cooler).toEqual({ quantity: 6, amount: "200.00" });
});

test("what was left of a batch counts on the day it was written off, outside the cost", () => {
  const facts = ledger({
    batches: [
      batch({ remaining: 2, createdAt: new Date("2025-05-01"), writtenOffAt: new Date("2026-12-31T10:00:00Z") }),
      batch({ kind: "plug", priceMode: "unit", priceAmount: "10.50", remaining: 1, writtenOffAt: new Date("2026-12-31T10:00:00Z") }),
      batch({ writtenOffAt: new Date("2026-12-31T22:00:00Z") }),
      batch(),
    ],
  });
  const summary = summarize(facts, inYear(2026));

  expect(summary.writtenOff.cooler).toEqual({ quantity: 2, amount: "66.67" });
  expect(flowTotal(summary.writtenOff)).toEqual({ quantity: 3, amount: "77.17" });
  expect(summary).toMatchObject({ cost: "0.00", margin: "0.00" });
  expect(flowTotal(summarize(facts, inMonth(2027, 1)).writtenOff)).toEqual({ quantity: 3, amount: "100.00" });
  expect(listYears(facts, "2027-01-01")).toEqual([2027, 2026, 2025]);
});

test("shows a change only when there is something to compare with", () => {
  expect(changePercent("150.00", "100.00")).toBe(50);
  expect(changePercent(80, 100)).toBe(-20);
  expect(changePercent("10.00", "0.00")).toBeNull();
  expect(changePercent(null, "10.00")).toBeNull();
});

test("the current year opens unless the address names another tab", () => {
  expect(parseTab("2026", [2027, 2026], 2027)).toBe(2026);
  expect(parseTab("all", [2027, 2026], 2027)).toBe("all");
  for (const value of [undefined, "1999", "abc", ["2026", "all"]]) {
    expect(parseTab(value, [2027, 2026], 2027)).toBe(2027);
  }
});

test.each([
  [[105], [0, 50, 100, 150]],
  [[3, 1], [0, 1, 2, 3]],
  [[163004.5], [0, 50000, 100000, 150000, 200000]],
  [[-20, 60], [-20, 0, 20, 40, 60]],
  [[], [0, 1]],
])("marks the axis of %j", (values, ticks) => {
  expect(axisTicks(values)).toEqual(ticks);
});
