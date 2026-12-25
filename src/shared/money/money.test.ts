import { describe, expect, test } from "vitest";
import { formatMoney, formatPlain, lineCost, parseDecimal, roundMoney, unitPrice } from ".";

describe("parseDecimal", () => {
  test.each([
    ["5213,00", "5213"],
    ["5213.5", "5213.5"],
    [" -40 ", "-40"],
  ])("reads %j", (input, expected) => {
    expect(parseDecimal(input)?.toString()).toBe(expected);
  });

  test.each(["", "  ", "abc", "1,2,3", "1e3", "Infinity"])("refuses %j", (input) => {
    expect(parseDecimal(input)).toBeNull();
  });
});

describe("rounding and format", () => {
  test("rounds half up to kopiyky", () => {
    expect(roundMoney("130.325")).toBe("130.33");
    expect(roundMoney("-0.005")).toBe("-0.01");
  });

  test("formats with two decimals and a comma", () => {
    expect(formatMoney("792")).toBe("792,00");
  });
});

describe("batch prices", () => {
  test("derives the unit price from the total price (AC-01)", () => {
    expect(formatMoney(unitPrice("total", "5213.00", 40))).toBe("130,33");
  });

  test("keeps a unit price as entered", () => {
    expect(unitPrice("unit", "130.00", 40).toString()).toBe("130");
  });

  test("does not round the unit price inside a line cost (AC-07)", () => {
    expect(lineCost("total", "5213.00", 40, 40).toString()).toBe("5213");
    expect(lineCost("total", "100.00", 3, 3).toString()).toBe("100");
    expect(lineCost("unit", "130.00", 10, 3).toString()).toBe("390");
  });
});

test("keeps meaningful digits of a rate", () => {
  expect(formatPlain("0.6000", 2)).toBe("0,60");
  expect(formatPlain("0.1250", 2)).toBe("0,125");
  expect(formatPlain("7.00")).toBe("7");
});
