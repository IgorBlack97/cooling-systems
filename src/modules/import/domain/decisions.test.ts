import { describe, expect, it } from "vitest";
import { AppError } from "../../../shared/errors";
import { assertValidDecisions } from "./decisions";

const codeOf = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return (e as AppError).code;
  }
  throw new Error("expected an AppError");
};
const state = { payment: "paid", delivery: "received", payoutGiven: true };

describe("assertValidDecisions (review R4: a decision is checked before anything is mapped or written)", () => {
  it("accepts a skip, a full state, a state with values, and values alone", () => {
    expect(() =>
      assertValidDecisions(
        { 7: { skip: true }, 8: state, 9: { ...state, values: { sourceName: "OLX", saleKop: 100 } }, 10: { values: { sourceName: "OLX" } } },
        { "36:cooler": { skip: true }, "37:psu": { accept: true }, "40:extra": { values: { name: "Кабель", unitPriceKop: 100 } } },
      ),
    ).not.toThrow();
  });

  it("accepts nothing at all", () => {
    expect(() => assertValidDecisions(undefined, undefined)).not.toThrow();
  });

  it.each([
    ["skip: false", { 7: { skip: false } }],
    ["a skip next to other keys", { 7: { skip: true, payment: "paid" } }],
    ["an unknown payment", { 7: { ...state, payment: "Paid" } }],
    ["an unknown delivery", { 7: { ...state, delivery: "sent" } }],
    ["a payoutGiven that is not a boolean", { 7: { ...state, payoutGiven: "yes" } }],
    ["a state with a missing part", { 7: { payment: "paid" } }],
    ["an unknown key", { 7: { ...state, colour: "red" } }],
    ["an unknown value key", { 7: { values: { sale: 1 } } }],
    ["a fractional amount", { 7: { values: { saleKop: 1.5 } } }],
    ["a row that is not a number", { abc: { skip: true } }],
    ["a decision that is not an object", { 7: "skip" }],
  ])("refuses %s", (_name, decisions) => {
    expect(codeOf(() => assertValidDecisions(decisions as never, undefined))).toBe("import.invalid_config");
  });

  it.each([
    ["a block that does not exist", { "36:cooling": { skip: true } }],
    ["a key without a block", { "36": { skip: true } }],
    ["accept: false", { "36:cooler": { accept: false } }],
    ["skip: false", { "36:cooler": { skip: false } }],
    ["a fractional quantity", { "36:cooler": { values: { quantity: 1.5 } } }],
    ["an unknown value key", { "36:cooler": { values: { title: "x" } } }],
  ])("refuses a batch decision with %s", (_name, batchDecisions) => {
    expect(codeOf(() => assertValidDecisions(undefined, batchDecisions as never))).toBe("import.invalid_config");
  });

  it("names the decision it refuses", () => {
    try {
      assertValidDecisions({ 7: { skip: false } } as never, undefined);
    } catch (e) {
      expect((e as AppError).message).toContain("7");
    }
  });
});
