import { validationError } from "../../../shared/errors";

/** Quantity typed in a form: a whole number above zero. "3.0" is how a spreadsheet writes 3. */
export function parseQuantity(raw: string): number {
  const m = /^(\d+)(?:\.0+)?$/.exec(raw.trim());
  const value = m ? Number(m[1]) : Number.NaN;
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw validationError("quantity", "Кількість має бути цілим числом більше нуля");
  }
  return value;
}

/** Price per piece typed in hryvnias («85,50» or «85.50») → integer kopecks, no floats. */
export function parseUnitPriceKop(raw: string): number {
  const text = raw.trim();
  if (/^-\d+(?:[.,]\d+)?$/.test(text)) throw validationError("unit_price", "Ціна не може бути від'ємною");
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(text);
  const value = m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : Number.NaN;
  if (!Number.isSafeInteger(value)) {
    throw validationError("unit_price", "Ціна має бути числом із точністю до копійки");
  }
  return value;
}
