import Decimal from "decimal.js";
import { z } from "zod";
import { PART_KINDS, type PartKind } from "@/shared/lib/parts";
import { decimalField, integerField } from "@/shared/lib/validation";
import { formatMoney, lineCost, parseDecimal, type PriceMode, roundMoney, unitPrice } from "@/shared/money";

export type Batch = {
  id: number;
  kind: PartKind;
  name: string;
  shop: string | null;
  // The parcels it travels in, as they were typed.
  trackingNumbers: string[];
  quantity: number;
  remaining: number;
  correction: number;
  priceMode: PriceMode;
  priceAmount: string;
  // Null while the batch is paid for and still on the way: no order can take from it yet.
  receivedAt: Date | null;
  // A written-off batch is not part of the stock: no order can take from it.
  writtenOffAt: Date | null;
};

// A batch as the stock page shows it, with the units live orders hold.
export type StockBatch = Batch & { taken: number };

export const batchSchema = z.object({
  kind: z.enum(PART_KINDS, { error: "Виберіть вид" }),
  name: z.string().trim().min(1, "Вкажіть назву").max(255, "Назва — до 255 символів"),
  shop: z
    .string()
    .trim()
    .max(255, "Магазин — до 255 символів")
    .transform((shop) => shop || null),
  quantity: integerField("Кількість — ціле число від 1", { min: 1 }),
  priceMode: z.enum(["total", "unit"]),
  priceAmount: decimalField("Ціна — число від 0", { max: "9999999999.99", scale: 2 }),
  // Empty inputs of the form are not numbers. Left out: an edited batch keeps its own.
  trackingNumbers: z
    .array(z.string().trim().max(100, "Трек-номер — до 100 символів"))
    .transform((numbers) => [...new Set(numbers.filter(Boolean))])
    .optional(),
  // Left out: a new batch is in the stock, an edited one stays as it was.
  received: z.boolean().optional(),
});

export type BatchData = z.output<typeof batchSchema>;

// Without `remaining` an edit leaves the stock as it is, whatever orders took while the form was open.
export const batchEditSchema = batchSchema.extend({
  remaining: integerField("Залишок — ціле число від 0", { min: 0 }).optional(),
});

export type BatchPlace = "stock" | "on_the_way" | "written_off";

// Only the units in the stock can be counted on and taken.
export function batchPlace({ receivedAt, writtenOffAt }: Pick<Batch, "receivedAt" | "writtenOffAt">): BatchPlace {
  if (writtenOffAt) return "written_off";
  return receivedAt ? "stock" : "on_the_way";
}

// What the remaining units cost when they were bought.
export function stockValue(
  batches: readonly Pick<Batch, "priceMode" | "priceAmount" | "quantity" | "remaining">[],
): string {
  return roundMoney(
    batches.reduce(
      (sum, batch) => sum.plus(lineCost(batch.priceMode, batch.priceAmount, batch.quantity, batch.remaining)),
      new Decimal(0),
    ),
  );
}

export function batchStatus(remaining: number): "active" | "used" {
  return remaining === 0 ? "used" : "active";
}

// Fewer units than this, in all batches of a kind, is worth a warning.
const LOW_STOCK = 5;

// Null while there is enough, and for a kind that was never bought.
export function stockWarning(batches: readonly { remaining: number }[]): "low" | "out" | null {
  if (batches.length === 0) return null;
  const total = totalRemaining(batches);
  if (total === 0) return "out";
  return total < LOW_STOCK ? "low" : null;
}

export function totalRemaining(batches: readonly { remaining: number }[]): number {
  return batches.reduce((sum, batch) => sum + batch.remaining, 0);
}

// What the two price inputs show: the one typed last stays, the other follows it.
export function linkedPrices(quantity: string, priceMode: PriceMode, priceAmount: string) {
  const count = /^\d+$/.test(quantity.trim()) ? Number(quantity) : 0;
  const amount = parseDecimal(priceAmount);

  let other = "";
  if (count >= 1 && amount && !amount.isNegative()) {
    other = formatMoney(
      priceMode === "total" ? unitPrice("total", amount, count) : amount.times(count),
    );
  }
  return priceMode === "total" ? { total: priceAmount, unit: other } : { total: other, unit: priceAmount };
}

// A new bought quantity starts the stock over, unless the remaining units are given too.
// The stored difference is what keeps "bought - taken + correction = remaining" true.
export function editedBatch(batch: Batch, { remaining, received, ...data }: z.output<typeof batchEditSchema>): Batch {
  const left = remaining ?? (data.quantity === batch.quantity ? batch.remaining : data.quantity);
  const correction = batch.correction + (left - batch.remaining) - (data.quantity - batch.quantity);
  // The day it arrived is kept while the state stays the same.
  const same = received === undefined || received === Boolean(batch.receivedAt);
  const receivedAt = same ? batch.receivedAt : received ? new Date() : null;
  const trackingNumbers = data.trackingNumbers ?? batch.trackingNumbers;
  return { ...batch, ...data, trackingNumbers, remaining: left, correction, receivedAt };
}
