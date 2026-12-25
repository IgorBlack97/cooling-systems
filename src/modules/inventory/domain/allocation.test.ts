import { describe, expect, it } from "vitest";
import { AppError } from "../../../shared/errors";
import { planAllocation, suggestTopUp } from "./allocation";
import type { Batch } from "./batches";

const batch = (over: Partial<Batch> & { id: string }): Batch => ({
  componentId: "fan",
  purchaseDate: "2026-12-01",
  initialQuantity: 10,
  unitPriceKop: 8500,
  consumedBeforeImport: 0,
  activeAllocated: 0,
  everAllocated: false,
  ...over,
});

const errorOf = (fn: () => unknown): AppError => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return e as AppError;
  }
  throw new Error("expected an AppError");
};

describe("planAllocation — FIFO proposal", () => {
  it("splits between the older and newer batch and sums the cost (AC-08)", () => {
    const older = batch({ id: "a", initialQuantity: 2, unitPriceKop: 8500 });
    const newer = batch({ id: "b", purchaseDate: "2026-12-05", initialQuantity: 10, unitPriceKop: 9500 });
    const plan = planAllocation([newer, older], 3);
    expect(plan.lines).toEqual([
      { batchId: "a", quantity: 2, unitPriceKop: 8500 },
      { batchId: "b", quantity: 1, unitPriceKop: 9500 },
    ]);
    expect(plan.costKop).toBe(26500);
    expect(plan.missing).toBe(0);
  });

  it("takes only what is needed from one batch when it is enough", () => {
    const plan = planAllocation([batch({ id: "a" })], 4);
    expect(plan.lines).toEqual([{ batchId: "a", quantity: 4, unitPriceKop: 8500 }]);
  });

  it("respects what is already allocated to other orders", () => {
    const plan = planAllocation([batch({ id: "a", initialQuantity: 5, activeAllocated: 4 }), batch({ id: "b", purchaseDate: "2026-12-02" })], 3);
    expect(plan.lines.map((l) => [l.batchId, l.quantity])).toEqual([["a", 1], ["b", 2]]);
  });

  it("proposes the earlier purchase date first even if entered later (AC-60)", () => {
    const a = batch({ id: "0200", purchaseDate: "2026-12-01" });
    const b = batch({ id: "0100", purchaseDate: "2026-12-10" });
    expect(planAllocation([b, a], 1).lines[0].batchId).toBe("0200");
  });

  it("breaks date ties by id (AC-60)", () => {
    const a = batch({ id: "0100" });
    const b = batch({ id: "0200" });
    expect(planAllocation([b, a], 1).lines[0].batchId).toBe("0100");
  });

  it("skips exhausted batches (AC-12)", () => {
    const exhausted = batch({ id: "x", initialQuantity: 3, activeAllocated: 3 });
    const live = batch({ id: "y", purchaseDate: "2026-12-09" });
    expect(planAllocation([exhausted, live], 2).lines.map((l) => l.batchId)).toEqual(["y"]);
  });

  it("skips batches of a different component", () => {
    const other = batch({ id: "z", componentId: "psu" });
    const fan = batch({ id: "f", purchaseDate: "2026-12-09" });
    expect(planAllocation([other, fan], 1, undefined, "fan").lines.map((l) => l.batchId)).toEqual(["f"]);
  });
});

describe("planAllocation — shortage (AC-10)", () => {
  it("throws stock.insufficient and says how many pieces are missing", () => {
    const err = errorOf(() => planAllocation([batch({ id: "a", initialQuantity: 2 })], 3));
    expect(err.code).toBe("stock.insufficient");
    expect(err.message).toContain("1");
    expect(err.message).toContain("від'ємним");
  });

  it("reports the full shortage when the stock is empty", () => {
    const err = errorOf(() => planAllocation([], 3));
    expect(err.code).toBe("stock.insufficient");
    expect(err.message).toContain("3");
  });

  it("never plans more than a batch has left", () => {
    const plan = planAllocation([batch({ id: "a", initialQuantity: 2 }), batch({ id: "b", purchaseDate: "2026-12-02", initialQuantity: 1 })], 3);
    expect(plan.lines.reduce((s, l) => s + l.quantity, 0)).toBe(3);
    expect(plan.lines.every((l) => l.quantity > 0)).toBe(true);
  });
});

describe("planAllocation — manual picks", () => {
  it("accepts a non-oldest batch and costs by the chosen one (AC-11)", () => {
    const older = batch({ id: "old", unitPriceKop: 8500 });
    const newer = batch({ id: "new", purchaseDate: "2026-12-09", unitPriceKop: 9500 });
    const plan = planAllocation([older, newer], 2, [{ batchId: "new", quantity: 2 }]);
    expect(plan.lines).toEqual([{ batchId: "new", quantity: 2, unitPriceKop: 9500 }]);
    expect(plan.costKop).toBe(19000);
    expect(plan.missing).toBe(0);
  });

  it("is not an error when the chosen batch has less than needed: it reports what is missing (AC-12)", () => {
    const one = batch({ id: "one", initialQuantity: 1 });
    const five = batch({ id: "five", purchaseDate: "2026-12-09", initialQuantity: 5 });
    const plan = planAllocation([one, five], 3, [{ batchId: "one", quantity: 1 }]);
    expect(plan.lines).toEqual([{ batchId: "one", quantity: 1, unitPriceKop: 8500 }]);
    expect(plan.missing).toBe(2);
  });

  it("review G6: an empty list of picks is a manual choice of nothing: everything is missing, FIFO is not used", () => {
    const older = batch({ id: "a", initialQuantity: 5 });
    const plan = planAllocation([older], 3, []);
    expect(plan).toEqual({ lines: [], costKop: 0, missing: 3 });
    expect(planAllocation([older], 3).lines).toEqual([{ batchId: "a", quantity: 3, unitPriceKop: 8500 }]);
  });

  it("rejects picking an exhausted batch", () => {
    const dead = batch({ id: "dead", initialQuantity: 2, activeAllocated: 2 });
    const live = batch({ id: "live", purchaseDate: "2026-12-09" });
    expect(errorOf(() => planAllocation([dead, live], 1, [{ batchId: "dead", quantity: 1 }])).code).toBe("stock.batch_insufficient");
  });

  it("rejects picking more than the batch has left", () => {
    const b = batch({ id: "b", initialQuantity: 3 });
    const other = batch({ id: "o", purchaseDate: "2026-12-09" });
    expect(errorOf(() => planAllocation([b, other], 5, [{ batchId: "b", quantity: 4 }])).code).toBe("stock.batch_insufficient");
  });

  it("review G12: a fractional, zero or negative pick is refused before it can reach the database", () => {
    const b = batch({ id: "b" });
    for (const quantity of [1.5, 0, -1, Number.NaN]) {
      expect(errorOf(() => planAllocation([b], 3, [{ batchId: "b", quantity }])).code).toBe("validation.picks");
    }
  });

  it("rejects picks that add up to more than the order needs", () => {
    const b = batch({ id: "b" });
    expect(errorOf(() => planAllocation([b], 2, [{ batchId: "b", quantity: 3 }])).code).toBe("allocation.picks_exceed");
  });

  it("rejects a pick of an unknown batch", () => {
    expect(errorOf(() => planAllocation([batch({ id: "b" })], 1, [{ batchId: "nope", quantity: 1 }])).code).toBe("stock.batch_insufficient");
  });

  it("still throws stock.insufficient when no combination of batches can cover the quantity", () => {
    const one = batch({ id: "one", initialQuantity: 1 });
    const err = errorOf(() => planAllocation([one], 3, [{ batchId: "one", quantity: 1 }]));
    expect(err.code).toBe("stock.insufficient");
    expect(err.message).toContain("2");
  });
});

describe("planAllocation — input", () => {
  it.each([0, -1, 1.5])("rejects quantity %s", (q) => {
    expect(errorOf(() => planAllocation([batch({ id: "a" })], q)).code).toBe("validation.quantity");
  });
});

describe("suggestTopUp (AC-12)", () => {
  const exhausted = batch({ id: "x", initialQuantity: 2, activeAllocated: 2 });
  const one = batch({ id: "one", purchaseDate: "2026-12-02", initialQuantity: 1 });
  const five = batch({ id: "five", purchaseDate: "2026-12-03", initialQuantity: 5, unitPriceKop: 9000 });

  it("never suggests the exhausted batch and tops up from another batch", () => {
    const lines = suggestTopUp([exhausted, one, five], 2, [{ batchId: "one", quantity: 1 }]);
    expect(lines).toEqual([{ batchId: "five", quantity: 2, unitPriceKop: 9000 }]);
  });

  it("counts what the picks already take from a batch", () => {
    const lines = suggestTopUp([five], 3, [{ batchId: "five", quantity: 4 }]);
    expect(lines).toEqual([{ batchId: "five", quantity: 1, unitPriceKop: 9000 }]);
  });

  it("returns fewer pieces than asked when stock cannot cover it", () => {
    expect(suggestTopUp([one], 3, []).reduce((s, l) => s + l.quantity, 0)).toBe(1);
  });

  it("returns nothing when nothing is missing", () => {
    expect(suggestTopUp([five], 0, [])).toEqual([]);
  });
});
