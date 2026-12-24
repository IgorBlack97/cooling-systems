import { describe, expect, it } from "vitest";
import { formatDate, formatKop, formatWeightDg, kopToInput } from "./format";

const NBSP = "\u00a0";

describe("formatKop", () => {
  it("DoD: 123456 kopecks → «1 234,56 ₴»", () => {
    expect(formatKop(123456)).toBe(`1${NBSP}234,56${NBSP}₴`);
  });
  it("always shows two decimals", () => {
    expect(formatKop(0)).toBe(`0,00${NBSP}₴`);
    expect(formatKop(5)).toBe(`0,05${NBSP}₴`);
    expect(formatKop(10000)).toBe(`100,00${NBSP}₴`);
  });
  it("groups thousands and millions", () => {
    expect(formatKop(100000000)).toBe(`1${NBSP}000${NBSP}000,00${NBSP}₴`);
    expect(formatKop(99999)).toBe(`999,99${NBSP}₴`);
  });
  it("shows a negative amount with a minus sign, never a float artefact", () => {
    expect(formatKop(-18600)).toBe(`−186,00${NBSP}₴`);
    expect(formatKop(-1)).toBe(`−0,01${NBSP}₴`);
  });
});

describe("formatDate", () => {
  it("turns an ISO date into DD.MM.YYYY", () => {
    expect(formatDate("2026-12-01")).toBe("01.12.2026");
  });
  it("leaves anything else as it is rather than inventing a date", () => {
    expect(formatDate("soon")).toBe("soon");
  });
});

describe("kopToInput", () => {
  it("writes kopecks as the text a money field takes", () => {
    expect(kopToInput(15000)).toBe("150,00");
    expect(kopToInput(8505)).toBe("85,05");
    expect(kopToInput(0)).toBe("0,00");
  });
});

describe("formatWeightDg", () => {
  it("shows tenths of a gram with one decimal", () => {
    expect(formatWeightDg(1200)).toBe("120,0\u00a0г");
    expect(formatWeightDg(5)).toBe("0,5\u00a0г");
  });
});
