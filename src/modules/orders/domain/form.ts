import { formatPlain, parseDecimal } from "@/shared/money";
import { type Amounts, calculateAmounts, type CostPart } from "./amounts";
import type { OrderInput } from "./order-schema";

type Rates = { gramPrice: string; taxPercent: string; ownerFeePerKit: string };

// The settings only prefill a new order.
export function newOrderValues(rates: Rates): OrderInput {
  return {
    ttn: "",
    kitName: "",
    customerName: "",
    phone: "",
    source: "",
    comment: "",
    kitCount: "1",
    weightGrams: "",
    salePrice: "",
    gramPrice: formatPlain(rates.gramPrice, 2),
    taxPercent: formatPlain(rates.taxPercent),
    taxExempt: false,
    ownerFeePerKit: formatPlain(rates.ownerFeePerKit, 2),
    contractorManual: "",
    parts: [],
  };
}

// Empty counts as zero, as in a spreadsheet; anything else unreadable gives no preview.
function amount(input: string, max?: number): string | null {
  const value = input.trim() ? parseDecimal(input) : parseDecimal("0");
  if (!value || value.isNegative() || (max !== undefined && value.greaterThan(max))) return null;
  return value.toString();
}

export function previewAmounts(values: OrderInput, parts: readonly CostPart[]): Amounts | null {
  const weightGrams = amount(values.weightGrams);
  const gramPrice = amount(values.gramPrice);
  const salePrice = amount(values.salePrice);
  const taxPercent = amount(values.taxPercent, 100);
  const ownerFeePerKit = amount(values.ownerFeePerKit);
  const kitCount = /^\d*$/.test(values.kitCount.trim()) ? Number(values.kitCount) : null;

  if (
    weightGrams === null ||
    gramPrice === null ||
    salePrice === null ||
    taxPercent === null ||
    ownerFeePerKit === null ||
    kitCount === null
  ) {
    return null;
  }
  return calculateAmounts({
    weightGrams,
    gramPrice,
    salePrice,
    taxPercent,
    taxExempt: values.taxExempt,
    ownerFeePerKit,
    kitCount,
    parts,
  });
}
