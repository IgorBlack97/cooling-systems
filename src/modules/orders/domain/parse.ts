import { validationError } from "../../../shared/errors";

type KopeckField = "sale_amount" | "price_per_gram" | "loss";

const KOPECK_MESSAGES: Record<KopeckField, string> = {
  sale_amount: "Сума продажу має бути числом не меншим за нуль із точністю до копійки",
  price_per_gram: "Ціна грама має бути числом не меншим за нуль із точністю до копійки",
  loss: "Збиток має бути числом не меншим за нуль із точністю до копійки",
};

/** "1234,56" / "1234.56" → [integer part, fractional digits] without going through floats. */
function splitDecimal(raw: string | number, maxFraction: number): [string, string] | null {
  const text = String(raw).trim();
  const match = /^(\d+)(?:[.,](\d+))?$/.exec(text);
  if (!match) return null;
  const fraction = match[2] ?? "";
  if (fraction.length > maxFraction) return null;
  return [match[1], fraction.padEnd(maxFraction, "0")];
}

function toSafeInteger(whole: string, fraction: string, scale: number): number | null {
  const value = Number(whole) * scale + Number(fraction || "0");
  return Number.isSafeInteger(value) ? value : null;
}

/** Money text → integer kopecks. Zero is allowed. */
export function parseKopecks(raw: string | number, field: KopeckField = "sale_amount"): number {
  const parts = splitDecimal(raw, 2);
  const value = parts && toSafeInteger(parts[0], parts[1], 100);
  if (value === null || value === undefined) throw validationError(field, KOPECK_MESSAGES[field]);
  return value;
}

/** Print weight in grams (one decimal at most) → tenths of a gram. */
export function parseWeightDg(raw: string | number): number {
  const parts = splitDecimal(raw, 1);
  const value = parts && toSafeInteger(parts[0], parts[1], 10);
  if (value === null || value === undefined) {
    throw validationError("print_weight", "Вага друку має бути числом не меншим за нуль із точністю до 0,1 г");
  }
  return value;
}

/** Tax coefficient above 0 and up to 1 with at most two decimals → hundredths (0,93 → 93). */
export function parseTaxCoeffHundredths(raw: string | number): number {
  const parts = splitDecimal(raw, 2);
  const value = parts && toSafeInteger(parts[0], parts[1], 100);
  if (value === null || value === undefined || value < 1 || value > 100) {
    throw validationError(
      "tax_coeff",
      "Коефіцієнт має бути більшим за нуль, не більшим за одиницю й мати не більше двох знаків після коми",
    );
  }
  return value;
}
