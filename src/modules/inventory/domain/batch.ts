import { z } from "zod";
import { PART_KINDS, type PartKind } from "@/shared/lib/parts";
import { decimalField, integerField } from "@/shared/lib/validation";
import { formatMoney, parseDecimal, type PriceMode, unitPrice } from "@/shared/money";

export type Batch = {
  id: number;
  kind: PartKind;
  name: string;
  shop: string | null;
  quantity: number;
  remaining: number;
  correction: number;
  priceMode: PriceMode;
  priceAmount: string;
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
});

export type BatchData = z.output<typeof batchSchema>;

export const batchNameSchema = batchSchema.pick({ name: true });

export const remainingSchema = z.object({
  remaining: integerField("Залишок — ціле число від 0", { min: 0 }),
});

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

// The stored difference is what keeps "bought - taken + correction = remaining" true.
export function correctedStock(batch: { remaining: number; correction: number }, remaining: number) {
  return { remaining, correction: batch.correction + (remaining - batch.remaining) };
}
