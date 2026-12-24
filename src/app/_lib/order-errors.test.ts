import { describe, expect, it } from "vitest";
import { AppError } from "../../shared/errors";
import { toFormResult } from "./order-errors";

describe("toFormResult", () => {
  it.each([
    ["validation.source", "source"],
    ["validation.sale_amount", "saleAmount"],
    ["validation.print_weight", "printWeight"],
    ["validation.items", "items"],
  ])("%s goes beside its field %s", (code, field) => {
    expect(toFormResult(new AppError(code, "message"))).toEqual({ fieldErrors: { [field]: "message" } });
  });

  it("anything else is a message above the form", () => {
    expect(toFormResult(new AppError("stock.insufficient", "бракує 1"))).toEqual({ alert: "бракує 1" });
    expect(toFormResult(new AppError("order.shipped_locked", "після відправлення"))).toEqual({ alert: "після відправлення" });
  });

  it("a failure that is not an AppError is not hidden", () => {
    expect(() => toFormResult(new Error("boom"))).toThrow("boom");
  });
});
