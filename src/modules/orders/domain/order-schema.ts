import { z } from "zod";
import { decimalField, integerField, scaleMessage } from "@/shared/lib/validation";
import { parseDecimal } from "@/shared/money";
import { SOURCES } from "./order";

export const NOT_SAVED = "Замовлення не збережене, перевірте поля.";

const MONEY_MAX = "9999999999.99";

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((text) => text || null);

// Empty means "use the automatic amount"; zero and negative amounts are real values.
const manualAmount = z.string().transform((input, context) => {
  if (!input.trim()) return null;
  const value = parseDecimal(input);
  if (!value || value.abs().greaterThan(MONEY_MAX)) {
    context.addIssue({ code: "custom", message: "Сума — число" });
    return z.NEVER;
  }
  if (value.decimalPlaces() > 2) {
    context.addIssue({ code: "custom", message: scaleMessage(2) });
    return z.NEVER;
  }
  return value.toFixed(2);
});

// Empty means there was no extra spending.
const extraCost = z
  .string()
  .transform((input) => input.trim() || "0")
  .pipe(decimalField("Додаткові витрати — число від 0", { max: "99999999.99", scale: 2 }));

const partSchema = z.object({
  batchId: z.number().int().positive(),
  quantity: integerField("Кількість — ціле число від 1", { min: 1 }),
});

// Limits follow the column sizes and CHECK constraints of the orders table.
export const orderSchema = z.object({
  ttn: z.string().trim().min(1, "Вкажіть ТТН").max(64, "ТТН — до 64 символів"),
  kitName: optionalText(255, "Назва — до 255 символів"),
  customerName: optionalText(255, "Ім'я — до 255 символів"),
  phone: optionalText(32, "Телефон — до 32 символів"),
  source: z
    .union([z.literal(""), z.enum(SOURCES)], { error: "Виберіть джерело зі списку" })
    .transform((source) => source || null),
  comment: optionalText(10_000, "Коментар — до 10000 символів"),
  // Far above a real order; a mistyped phone number would overflow the stored amounts.
  kitCount: integerField("Комплектів — ціле число від 1 до 1000", { min: 1, max: 1000 }),
  weightGrams: decimalField("Вкажіть вагу — число від 0", { max: "99999999.99", scale: 2 }),
  salePrice: decimalField("Вкажіть ціну продажу — число від 0", { max: MONEY_MAX, scale: 2 }),
  gramPrice: decimalField("Ціна грама — число від 0", { max: "999999.9999", scale: 4 }),
  taxPercent: decimalField("Податок — від 0 до 100%", { max: "100", scale: 2 }),
  taxExempt: z.boolean(),
  ownerFeePerKit: decimalField("Комісія — число від 0", { max: MONEY_MAX, scale: 2 }),
  extraCost,
  contractorManual: manualAmount,
  parts: z
    .array(partSchema)
    .refine((parts) => new Set(parts.map((part) => part.batchId)).size === parts.length, "Партія вибрана двічі"),
});

export type OrderData = z.output<typeof orderSchema>;
export type OrderInput = z.input<typeof orderSchema>;
