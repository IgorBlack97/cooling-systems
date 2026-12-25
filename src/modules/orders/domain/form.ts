import type { PartRequest } from "@/modules/inventory";
import { formatPlain, parseDecimal } from "@/shared/money";
import type { Source } from "./order";
import { type Amounts, calculateAmounts, type CostPart } from "./amounts";
import type { OrderInput } from "./order-schema";

export type Rates = { gramPrice: string; taxPercent: string; ownerFeePerKit: string };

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
    extraCost: "",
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
  const extraCost = amount(values.extraCost);
  const kitCount = /^\d*$/.test(values.kitCount.trim()) ? Number(values.kitCount) : null;

  if (
    weightGrams === null ||
    gramPrice === null ||
    salePrice === null ||
    taxPercent === null ||
    ownerFeePerKit === null ||
    extraCost === null ||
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
    extraCost,
    kitCount,
    parts,
  });
}

// What the contractor gets: the owner's own sum, or the calculated one.
export function contractorAmount(manual: string, amounts: Amounts | null): string | undefined {
  return manual.trim() ? parseDecimal(manual)?.toString() : amounts?.contractorAuto;
}

// The rate field is locked while exempt, so a rate the schema refuses could not be corrected there.
export function exemptionPatch(values: OrderInput, taxExempt: boolean, savedRate: string): Partial<OrderInput> {
  const rate = parseDecimal(values.taxPercent);
  const savable = rate !== null && !rate.isNegative() && !rate.greaterThan(100) && rate.decimalPlaces() <= 2;
  return taxExempt && !savable ? { taxExempt, taxPercent: savedRate } : { taxExempt };
}

// The order as it was saved, in the form's strings.
export type SavedOrder = {
  ttn: string;
  kitName: string | null;
  customerName: string | null;
  phone: string | null;
  source: Source | null;
  comment: string | null;
  kitCount: number;
  weightGrams: string;
  salePrice: string;
  gramPrice: string;
  taxPercent: string;
  taxExempt: boolean;
  ownerFeePerKit: string;
  extraCost: string;
  contractorManual: string | null;
};

export function orderValues(order: SavedOrder, parts: readonly PartRequest[]): OrderInput {
  return {
    ttn: order.ttn,
    kitName: order.kitName ?? "",
    customerName: order.customerName ?? "",
    phone: order.phone ?? "",
    source: order.source ?? "",
    comment: order.comment ?? "",
    kitCount: String(order.kitCount),
    weightGrams: formatPlain(order.weightGrams),
    salePrice: formatPlain(order.salePrice, 2),
    gramPrice: formatPlain(order.gramPrice, 2),
    taxPercent: formatPlain(order.taxPercent),
    taxExempt: order.taxExempt,
    ownerFeePerKit: formatPlain(order.ownerFeePerKit, 2),
    extraCost: Number(order.extraCost) === 0 ? "" : formatPlain(order.extraCost, 2),
    contractorManual: order.contractorManual === null ? "" : formatPlain(order.contractorManual, 2),
    parts: parts.map(({ batchId, quantity }) => ({ batchId, quantity: String(quantity) })),
  };
}
