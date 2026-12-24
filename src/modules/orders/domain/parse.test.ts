import { describe, expect, it } from "vitest";
import { AppError } from "../../../shared/errors";
import { parseKopecks, parseTaxCoeffHundredths, parseWeightDg } from "./parse";

const errorOf = (fn: () => unknown): AppError => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return e as AppError;
  }
  throw new Error("expected an AppError");
};

describe("parseKopecks (AC-75, AC-76)", () => {
  it.each([
    ["1234,56", 123456],
    ["1234.56", 123456],
    ["1700", 170000],
    ["0", 0],
    ["0,5", 50],
    ["0.05", 5],
    [" 12,3 ", 1230],
    ["1 234,56".replace(" ", ""), 123456],
  ])("parses %j as %i kopecks", (raw, kop) => {
    expect(parseKopecks(raw)).toBe(kop);
  });

  it.each(["", "  ", "abc", "-1", "-0,01", "1,234", "1e3", "1,2,3", "12 грн", ",5", "5,"])("rejects %j", (raw) => {
    expect(errorOf(() => parseKopecks(raw)).code).toBe("validation.sale_amount");
  });

  it("uses the price-per-gram error code and message for that field (AC-76)", () => {
    const err = errorOf(() => parseKopecks("-1", "price_per_gram"));
    expect(err.code).toBe("validation.price_per_gram");
    expect(err.message).toBe("Ціна грама має бути числом не меншим за нуль із точністю до копійки");
  });

  it("explains the sale amount rule (AC-75)", () => {
    expect(errorOf(() => parseKopecks("x")).message).toBe(
      "Сума продажу має бути числом не меншим за нуль із точністю до копійки",
    );
  });

  it("rejects amounts beyond safe integer kopecks", () => {
    expect(errorOf(() => parseKopecks("99999999999999999")).code).toBe("validation.sale_amount");
  });
});

describe("parseWeightDg (AC-15)", () => {
  it.each([
    ["120,5", 1205],
    ["120.5", 1205],
    ["0", 0],
    ["10", 100],
    ["0,1", 1],
  ])("parses %j as %i tenths of a gram", (raw, dg) => {
    expect(parseWeightDg(raw)).toBe(dg);
  });

  it.each(["120,55", "-1", "abc", "", "1e2", "0,05"])("rejects %j", (raw) => {
    const err = errorOf(() => parseWeightDg(raw));
    expect(err.code).toBe("validation.print_weight");
    expect(err.message).toBe("Вага друку має бути числом не меншим за нуль із точністю до 0,1 г");
  });
});

describe("parseTaxCoeffHundredths (AC-48)", () => {
  it.each([
    ["0,93", 93],
    ["0.93", 93],
    ["1", 100],
    ["1,00", 100],
    ["0,5", 50],
    ["0,01", 1],
  ])("parses %j as %i hundredths", (raw, h) => {
    expect(parseTaxCoeffHundredths(raw)).toBe(h);
  });

  it.each(["0", "0,00", "-0,5", "1,01", "2", "0,925", "abc", ""])("rejects %j", (raw) => {
    const err = errorOf(() => parseTaxCoeffHundredths(raw));
    expect(err.code).toBe("validation.tax_coeff");
    expect(err.message).toBe(
      "Коефіцієнт має бути більшим за нуль, не більшим за одиницю й мати не більше двох знаків після коми",
    );
  });
});
