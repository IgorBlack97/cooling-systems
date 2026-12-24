import { describe, expect, it } from "vitest";
import { AppError } from "../../../shared/errors";
import { type Batch, fifoOrder, isUsed, remaining, validateBatchChange, validateNewBatch, writtenOff } from "./batches";

const batch = (over: Partial<Batch> = {}): Batch => ({
  id: "b1",
  componentId: "c1",
  purchaseDate: "2026-12-01",
  initialQuantity: 10,
  unitPriceKop: 8500,
  consumedBeforeImport: 0,
  activeAllocated: 0,
  everAllocated: false,
  ...over,
});

const codeOf = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return (e as AppError).code;
  }
  throw new Error("expected an AppError");
};

describe("remaining / writtenOff / isUsed", () => {
  it("remaining = initial − consumed before import − active allocations", () => {
    expect(remaining(batch({ initialQuantity: 10, consumedBeforeImport: 3, activeAllocated: 4 }))).toBe(3);
  });

  it("writtenOff counts imported consumption and active allocations", () => {
    expect(writtenOff(batch({ consumedBeforeImport: 3, activeAllocated: 5 }))).toBe(8);
  });

  it("a batch is used once anything was ever allocated, even if released (AC-58)", () => {
    expect(isUsed(batch())).toBe(false);
    expect(isUsed(batch({ everAllocated: true, activeAllocated: 0 }))).toBe(true);
  });

  it("an imported batch with consumption but no allocations is used (AC-58)", () => {
    expect(isUsed(batch({ consumedBeforeImport: 2 }))).toBe(true);
  });
});

describe("fifoOrder", () => {
  it("orders by purchase date, oldest first, without mutating the input", () => {
    const input = [batch({ id: "x", purchaseDate: "2026-12-10" }), batch({ id: "y", purchaseDate: "2026-12-01" })];
    expect(fifoOrder(input).map((b) => b.id)).toEqual(["y", "x"]);
    expect(input.map((b) => b.id)).toEqual(["x", "y"]);
  });

  it("puts the earlier entered batch first on equal dates, by UUIDv7 id (AC-60)", () => {
    const input = [batch({ id: "0192-b" }), batch({ id: "0192-a" })];
    expect(fifoOrder(input).map((b) => b.id)).toEqual(["0192-a", "0192-b"]);
  });

  it("a batch with an earlier date wins even if it was entered later (AC-60)", () => {
    const a = batch({ id: "0200-late-entered", purchaseDate: "2026-12-01" });
    const b = batch({ id: "0100-early-entered", purchaseDate: "2026-12-10" });
    expect(fifoOrder([b, a])[0].id).toBe(a.id);
  });
});

describe("validateNewBatch (AC-06)", () => {
  it("accepts a positive integer quantity and a zero or positive price", () => {
    expect(() => validateNewBatch({ quantity: 5, unitPriceKop: 0 })).not.toThrow();
    expect(() => validateNewBatch({ quantity: 1, unitPriceKop: 8500 })).not.toThrow();
  });

  it.each([0, -1, 1.5, Number.NaN])("rejects quantity %s with validation.quantity", (quantity) => {
    expect(codeOf(() => validateNewBatch({ quantity, unitPriceKop: 100 }))).toBe("validation.quantity");
  });

  it("rejects a negative or fractional price with validation.unit_price", () => {
    expect(codeOf(() => validateNewBatch({ quantity: 1, unitPriceKop: -1 }))).toBe("validation.unit_price");
    expect(codeOf(() => validateNewBatch({ quantity: 1, unitPriceKop: 10.5 }))).toBe("validation.unit_price");
  });

  it("explains the rule in Ukrainian", () => {
    try {
      validateNewBatch({ quantity: 0, unitPriceKop: 1 });
    } catch (e) {
      expect((e as AppError).message).toBe("Кількість має бути цілим числом більше нуля");
    }
  });
});

describe("validateBatchChange", () => {
  it("blocks lowering the quantity below what was written off (AC-07)", () => {
    const b = batch({ initialQuantity: 10, activeAllocated: 8 });
    expect(codeOf(() => validateBatchChange(b, { initialQuantity: 5 }))).toBe("batch.negative_remaining");
  });

  it("allows lowering the quantity down to exactly what was written off", () => {
    expect(() => validateBatchChange(batch({ initialQuantity: 10, activeAllocated: 8 }), { initialQuantity: 8 })).not.toThrow();
  });

  it("counts imported consumption when guarding the quantity", () => {
    const b = batch({ initialQuantity: 10, consumedBeforeImport: 6, activeAllocated: 2 });
    expect(codeOf(() => validateBatchChange(b, { initialQuantity: 7 }))).toBe("batch.negative_remaining");
  });

  it("still validates the new quantity itself", () => {
    expect(codeOf(() => validateBatchChange(batch(), { initialQuantity: 0 }))).toBe("validation.quantity");
  });

  it("blocks changing price or date of a used batch (AC-58)", () => {
    const used = batch({ everAllocated: true });
    expect(codeOf(() => validateBatchChange(used, { unitPriceKop: 9000 }))).toBe("batch.used");
    expect(codeOf(() => validateBatchChange(used, { purchaseDate: "2026-11-01" }))).toBe("batch.used");
  });

  it("blocks deleting a used batch even when all allocations were released (AC-58)", () => {
    expect(codeOf(() => validateBatchChange(batch({ everAllocated: true, activeAllocated: 0 }), { delete: true }))).toBe(
      "batch.used",
    );
  });

  it("blocks changing price of an imported batch that was partly consumed (AC-58)", () => {
    expect(codeOf(() => validateBatchChange(batch({ consumedBeforeImport: 4 }), { unitPriceKop: 9000 }))).toBe("batch.used");
  });

  it("allows changing price, date and deleting a never-used batch (AC-59)", () => {
    const fresh = batch();
    expect(() => validateBatchChange(fresh, { unitPriceKop: 9000 })).not.toThrow();
    expect(() => validateBatchChange(fresh, { purchaseDate: "2026-11-01" })).not.toThrow();
    expect(() => validateBatchChange(fresh, { delete: true })).not.toThrow();
  });

  it("does not treat resubmitting the same price or date of a used batch as a change", () => {
    const used = batch({ everAllocated: true });
    expect(() => validateBatchChange(used, { unitPriceKop: 8500, purchaseDate: "2026-12-01" })).not.toThrow();
  });

  it("rejects a negative new price on an unused batch", () => {
    expect(codeOf(() => validateBatchChange(batch(), { unitPriceKop: -5 }))).toBe("validation.unit_price");
  });
});
