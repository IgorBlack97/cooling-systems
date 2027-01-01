import Decimal from "decimal.js";
import type { BatchFact, PartFact } from "@/modules/inventory";
import { type OrderFact, type Source, SOURCES } from "@/modules/orders";
import { PART_KINDS, type PartKind } from "@/shared/lib/parts";
import { lineCost, roundMoney } from "@/shared/money";
import { dayOf, FIRST_MONTHLY_YEAR, inMonth, inYear, inYearUntil, monthsStarted, type Period, yearOf } from "./period";

export type Facts = { orders: OrderFact[]; parts: PartFact[]; batches: BatchFact[] };

// The facts with their days in the owner's calendar and the parts beside their order.
export type Ledger = {
  orders: (OrderFact & { day: string; paidDay: string | null; parts: PartFact[] })[];
  batches: (BatchFact & { day: string; writtenOffDay: string | null })[];
};

export type Flow = { quantity: number; amount: string };
export type SourceRow = { source: Source | null; orders: number; sale: string; averageCheck: string; margin: string };

// Money is a string with two decimals. Null means there is nothing to divide by.
export type Summary = {
  orders: number;
  kits: number;
  cancelled: number;
  cancelledPercent: number | null;
  sale: string;
  averageCheck: string | null;
  kitPrice: string | null;
  cost: string;
  kitCost: string | null;
  tax: string;
  margin: string;
  // Of the cost, like in the owner's spreadsheet.
  marginPercent: number | null;
  kitMargin: string | null;
  contractor: string;
  owner: string;
  // By the day of the payment, whenever the order was created.
  paid: string;
  grams: string;
  printing: string;
  extra: string;
  partsCost: string;
  // From the parts of the orders.
  used: Record<PartKind, Flow>;
  // By the day the batch was added.
  bought: Record<PartKind, Flow>;
  // What was left of a batch, by the day it was written off. Not part of the cost or the margin.
  writtenOff: Record<PartKind, Flow>;
  sources: SourceRow[];
  kitsWith: { power_supply: number; control_board: number };
  // Null is a part of an order whose coolers do not divide evenly between its kits.
  coolers: { perKit: number | null; kits: number }[];
  daysToShip: number | null;
  daysToDone: number | null;
};

export function toLedger({ orders, parts, batches }: Facts): Ledger {
  const byOrder = Map.groupBy(parts, (part) => part.orderId);
  return {
    orders: orders.map((order) => ({
      ...order,
      day: dayOf(order.createdAt),
      paidDay: order.paidAt && dayOf(order.paidAt),
      parts: byOrder.get(order.id) ?? [],
    })),
    batches: batches.map((batch) => ({
      ...batch,
      day: dayOf(batch.createdAt),
      writtenOffDay: batch.writtenOffAt && dayOf(batch.writtenOffAt),
    })),
  };
}

const total = <T>(rows: readonly T[], value: (row: T) => Decimal.Value) =>
  rows.reduce((sum, row) => sum.plus(value(row)), new Decimal(0));

const perOne = (amount: Decimal, count: number) => (count ? roundMoney(amount.dividedBy(count)) : null);

const percent = (part: Decimal.Value, whole: Decimal.Value) =>
  new Decimal(whole).isZero() ? null : new Decimal(part).dividedBy(whole).times(100).toDecimalPlaces(1).toNumber();

// Batches and order lines price their units in the same way; they differ in what divides a total price.
function flows<T extends { kind: PartKind; quantity: number }>(rows: readonly T[], cost: (row: T) => Decimal) {
  return Object.fromEntries(
    PART_KINDS.map((kind) => {
      const own = rows.filter((row) => row.kind === kind);
      const quantity = own.reduce((sum, row) => sum + row.quantity, 0);
      return [kind, { quantity, amount: roundMoney(total(own, cost)) }];
    }),
  ) as Record<PartKind, Flow>;
}

// All kinds together.
export const flowTotal = (flow: Record<PartKind, Flow>): Flow => ({
  quantity: PART_KINDS.reduce((sum, kind) => sum + flow[kind].quantity, 0),
  amount: roundMoney(total(PART_KINDS, (kind) => flow[kind].amount)),
});

const partCost = (part: PartFact) => lineCost(part.priceMode, part.priceAmount, part.batchQuantity, part.quantity);
const batchCost = (batch: BatchFact, quantity: number) =>
  lineCost(batch.priceMode, batch.priceAmount, batch.quantity, quantity);

const DAY = 24 * 60 * 60 * 1000;

// Orders whose dates were not recorded are left out.
function averageDays(orders: readonly OrderFact[], end: (order: OrderFact) => Date | null): number | null {
  const days = orders.flatMap((order) => {
    const date = end(order);
    return date ? [(date.getTime() - order.createdAt.getTime()) / DAY] : [];
  });
  return days.length ? Math.round((days.reduce((sum, value) => sum + value, 0) / days.length) * 10) / 10 : null;
}

function countCoolers(orders: Ledger["orders"]): Summary["coolers"] {
  const kits = new Map<number | null, number>();
  for (const { parts, kitCount } of orders) {
    const coolers = parts.reduce((sum, part) => sum + (part.kind === "cooler" ? part.quantity : 0), 0);
    const perKit = coolers % kitCount === 0 ? coolers / kitCount : null;
    kits.set(perKit, (kits.get(perKit) ?? 0) + kitCount);
  }
  return [...kits]
    .map(([perKit, count]) => ({ perKit, kits: count }))
    .sort((a, b) => (a.perKit ?? Infinity) - (b.perKit ?? Infinity));
}

// A spare unit in an order does not make one more kit.
function countKitsWith(orders: Ledger["orders"], kind: PartKind): number {
  return orders.reduce((sum, { parts, kitCount }) => {
    const units = parts.reduce((count, part) => count + (part.kind === kind ? part.quantity : 0), 0);
    return sum + Math.min(units, kitCount);
  }, 0);
}

export function summarize(ledger: Ledger, period: Period): Summary {
  const created = ledger.orders.filter((order) => period(order.day));
  // Cancelling sets the money of an order to zero, so a cancelled order is only counted.
  const orders = created.filter((order) => !order.cancelled);
  const cancelled = created.length - orders.length;
  const kits = orders.reduce((sum, order) => sum + order.kitCount, 0);

  const sale = total(orders, (order) => order.salePrice);
  const cost = total(orders, (order) => order.cost);
  const margin = total(orders, (order) => order.margin);
  const contractor = total(orders, (order) => order.contractor);
  const parts = orders.flatMap((order) => order.parts);

  return {
    orders: orders.length,
    kits,
    cancelled,
    cancelledPercent: percent(cancelled, created.length),
    sale: roundMoney(sale),
    averageCheck: perOne(sale, orders.length),
    kitPrice: perOne(sale, kits),
    cost: roundMoney(cost),
    kitCost: perOne(cost, kits),
    tax: roundMoney(sale.minus(total(orders, (order) => order.afterTax))),
    margin: roundMoney(margin),
    marginPercent: percent(margin, cost),
    kitMargin: perOne(margin, kits),
    contractor: roundMoney(contractor),
    owner: roundMoney(margin.minus(contractor)),
    paid: roundMoney(
      total(
        ledger.orders.filter((order) => !order.cancelled && order.paidDay && period(order.paidDay)),
        (order) => order.contractor,
      ),
    ),
    grams: total(orders, (order) => order.weightGrams).toString(),
    printing: roundMoney(total(orders, (order) => new Decimal(order.weightGrams).times(order.gramPrice))),
    extra: roundMoney(total(orders, (order) => order.extraCost)),
    partsCost: roundMoney(total(parts, partCost)),
    used: flows(parts, partCost),
    bought: flows(
      ledger.batches.filter((batch) => period(batch.day)),
      (batch) => batchCost(batch, batch.quantity),
    ),
    writtenOff: flows(
      ledger.batches
        .filter((batch) => batch.writtenOffDay && period(batch.writtenOffDay))
        .map((batch) => ({ ...batch, quantity: batch.remaining, bought: batch.quantity })),
      (batch) => lineCost(batch.priceMode, batch.priceAmount, batch.bought, batch.quantity),
    ),
    sources: [...SOURCES, null].flatMap((source) => {
      const own = orders.filter((order) => order.source === source);
      if (!own.length) return [];
      const sold = total(own, (order) => order.salePrice);
      return {
        source,
        orders: own.length,
        sale: roundMoney(sold),
        averageCheck: roundMoney(sold.dividedBy(own.length)),
        margin: roundMoney(total(own, (order) => order.margin)),
      };
    }),
    kitsWith: {
      power_supply: countKitsWith(orders, "power_supply"),
      control_board: countKitsWith(orders, "control_board"),
    },
    coolers: countCoolers(orders),
    daysToShip: averageDays(orders, (order) => order.shippedAt),
    daysToDone: averageDays(orders, (order) => order.doneAt),
  };
}

// Newest first. The current year is there even before its first order.
export function listYears(ledger: Ledger, today: string): number[] {
  const days = [
    ...ledger.orders.map((order) => order.day),
    ...ledger.batches.flatMap((batch) => (batch.writtenOffDay ? [batch.day, batch.writtenOffDay] : [batch.day])),
    today,
  ];
  return [...new Set(days.map(yearOf))].sort((a, b) => b - a);
}

// The months of the year that have begun.
export function summarizeMonths(ledger: Ledger, year: number, today: string): Summary[] {
  return Array.from({ length: monthsStarted(year, today) }, (_, index) => summarize(ledger, inMonth(year, index + 1)));
}

// The month that sold the most, from 0. Null until two months have sales: one has nothing to beat.
export function bestMonth(months: readonly Summary[]): number | null {
  const sold = months.filter((month) => Number(month.sale) > 0);
  if (sold.length < 2) return null;
  return months.indexOf(sold.reduce((best, month) => (Number(month.sale) > Number(best.sale) ? month : best)));
}

export function changePercent(now: Decimal.Value | null, before: Decimal.Value | null): number | null {
  if (now === null || before === null || Number(before) <= 0) return null;
  return percent(new Decimal(now).minus(before), before);
}

export type YearRow = {
  year: number;
  running: boolean;
  summary: Summary;
  // What the year is compared with: the year before, or only its same part while this one goes on.
  before: Summary | null;
};

export function compareYears(ledger: Ledger, today: string): YearRow[] {
  const years = listYears(ledger, today);
  return years.map((year) => {
    const running = year === yearOf(today);
    const previous = years.includes(year - 1) ? year - 1 : null;
    let before: Summary | null = null;
    if (previous && !running) before = summarize(ledger, inYear(previous));
    // A year without real dates has no "same part".
    if (previous && running && previous >= FIRST_MONTHLY_YEAR) before = summarize(ledger, inYearUntil(previous, today));
    return { year, running, summary: summarize(ledger, inYear(year)), before };
  });
}

export type StockRow = { kind: PartKind; remaining: number; value: string; monthsLeft: number | null };

const USAGE_MONTHS = 3;

// How long the stock lasts at the average use of the last full months, at most three of them.
export function stockNow(ledger: Ledger, today: string): StockRow[] {
  const [year, month] = [yearOf(today), Number(today.slice(5, 7))];
  const recent = Array.from({ length: USAGE_MONTHS }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 2 - index, 1));
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
  })
    .filter((one) => one.year >= FIRST_MONTHLY_YEAR)
    .map((one) => summarize(ledger, inMonth(one.year, one.month)));

  return PART_KINDS.map((kind) => {
    const batches = ledger.batches.filter((batch) => batch.kind === kind && batch.receivedAt && !batch.writtenOffAt);
    const remaining = batches.reduce((sum, batch) => sum + batch.remaining, 0);
    const used = recent.reduce((sum, summary) => sum + summary.used[kind].quantity, 0);
    return {
      kind,
      remaining,
      value: roundMoney(total(batches, (batch) => batchCost(batch, batch.remaining))),
      monthsLeft: used ? Math.round((remaining / (used / recent.length)) * 10) / 10 : null,
    };
  });
}
