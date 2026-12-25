import Decimal from "decimal.js";

// "total": the price was entered for the whole batch; "unit": for one piece.
export type PriceMode = "total" | "unit";

// Plain digits with a comma or a dot; no exponents, spaces inside or "Infinity".
const DECIMAL_PATTERN = /^-?\d+([.,]\d+)?$/;

export function parseDecimal(input: string): Decimal | null {
  const value = input.trim();
  return DECIMAL_PATTERN.test(value) ? new Decimal(value.replace(",", ".")) : null;
}

export function roundMoney(value: Decimal.Value): string {
  return new Decimal(value).toFixed(2, Decimal.ROUND_HALF_UP);
}

export function formatMoney(value: Decimal.Value): string {
  return roundMoney(value).replace(".", ",");
}

export function unitPrice(priceMode: PriceMode, priceAmount: Decimal.Value, batchQuantity: number): Decimal {
  return lineCost(priceMode, priceAmount, batchQuantity, 1);
}

// Divides last, so a long unit price is never rounded before multiplying.
export function lineCost(
  priceMode: PriceMode,
  priceAmount: Decimal.Value,
  batchQuantity: number,
  quantity: number,
): Decimal {
  const amount = new Decimal(priceAmount).times(quantity);
  return priceMode === "total" ? amount.dividedBy(batchQuantity) : amount;
}

// For inputs and rates: keeps every meaningful digit, at least `minDecimals` of them.
export function formatPlain(value: Decimal.Value, minDecimals = 0): string {
  const decimal = new Decimal(value);
  return decimal.toFixed(Math.max(minDecimals, decimal.decimalPlaces())).replace(".", ",");
}
