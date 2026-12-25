import { describe, expect, it } from "vitest";
import { AppError } from "../../../shared/errors";
import { assertResolved, buildReport, reconcile } from "./report";
import type { MappedImport } from "./map-rows";

const mapped = (over: Partial<MappedImport> = {}): MappedImport => ({
  batches: [],
  orders: [],
  payouts: [],
  pending: [],
  skipped: [],
  ...over,
});
const o = (orderNumber: number, saleKop: number, costKop: number) =>
  ({ orderNumber, saleKop, costKop }) as MappedImport["orders"][number];

describe("buildReport (AC-39)", () => {
  it("counts orders and sums sale and cost", () => {
    const r = buildReport(mapped({ orders: [o(1, 170000, 80000), o(2, 30000, 10000)] }));
    expect(r).toMatchObject({ ordersCount: 2, saleTotalKop: 200000, costTotalKop: 90000 });
  });

  it("owed to the father is the not-yet-given part of the transferred payouts", () => {
    const r = buildReport(
      mapped({
        payouts: [
          { orderNumber: 1, dueKop: 68100, givenKop: 68100, isGiven: true },
          { orderNumber: 2, dueKop: 50000, givenKop: 0, isGiven: false },
          { orderNumber: 3, dueKop: 0, givenKop: 0, isGiven: false },
          { orderNumber: 4, dueKop: 1000, givenKop: 3000, isGiven: true },
        ],
      }),
    );
    expect(r.owedToFatherKop).toBe(50000);
  });

  it("lists the pending rows and counts batches and assumed initial quantities", () => {
    const r = buildReport(
      mapped({
        batches: [
          { initialQuantityAssumed: true } as MappedImport["batches"][number],
          { initialQuantityAssumed: false } as MappedImport["batches"][number],
        ],
        pending: [{ rowNo: 5, orderNumber: 9, color: "X", reason: "unknown_color", detail: "d" }],
      }),
    );
    expect(r).toMatchObject({ batchesCount: 2, assumedInitialQuantityCount: 1 });
    expect(r.pending).toHaveLength(1);
  });

  it("counts the rows the owner skipped on purpose", () => {
    expect(buildReport(mapped({ skipped: [{ rowNo: 3, kind: "order" }, { rowNo: 36, kind: "batch" }] })).skippedCount).toBe(2);
  });

  it("an empty import is all zeros", () => {
    expect(buildReport(mapped())).toEqual({
      ordersCount: 0,
      saleTotalKop: 0,
      costTotalKop: 0,
      owedToFatherKop: 0,
      batchesCount: 0,
      assumedInitialQuantityCount: 0,
      skippedCount: 0,
      skipped: [],
      pending: [],
    });
  });
});

describe("assertResolved (AC-41)", () => {
  it("passes when nothing is pending", () => {
    expect(() => assertResolved(mapped())).not.toThrow();
  });

  it("refuses with import.unresolved_rows and says how many rows wait", () => {
    const pending = [
      { rowNo: 5, orderNumber: 9, color: "X", reason: "unknown_color" as const, detail: "d" },
      { rowNo: 6, orderNumber: 10, color: "Y", reason: "unknown_color" as const, detail: "d" },
    ];
    try {
      assertResolved(mapped({ pending }));
      throw new Error("expected an AppError");
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect((e as AppError).code).toBe("import.unresolved_rows");
      expect((e as AppError).message).toContain("2");
    }
  });
});

describe("reconcile", () => {
  const report = { ordersCount: 2, saleTotalKop: 200000, costTotalKop: 90000, owedToFatherKop: 50000 };
  it("is clean when every figure matches the sheet", () => {
    expect(reconcile(report, report)).toEqual({ matches: true, differences: [] });
  });
  it("shows both values for each figure that differs", () => {
    expect(reconcile(report, { ...report, saleTotalKop: 210000, ordersCount: 3 })).toEqual({
      matches: false,
      differences: [
        { field: "ordersCount", reported: 2, expected: 3 },
        { field: "saleTotalKop", reported: 200000, expected: 210000 },
      ],
    });
  });
});

describe("review R4: skipped rows and batches in the report", () => {
  it("the report lists the skipped rows, not only their count", () => {
    const skipped = [
      { rowNo: 21, kind: "order" as const, orderNumber: 14, saleKop: 100, costKop: 50 },
      { rowNo: 36, kind: "batch" as const, block: "psu" as const },
    ];
    const r = buildReport(mapped({ skipped }));
    expect(r.skippedCount).toBe(2);
    expect(r.skipped).toEqual(skipped);
  });

  it("reconcile compares the batches only when the sheet's batch count is given", () => {
    const report = buildReport(mapped({ batches: [{} as MappedImport["batches"][number]] }));
    const totals = { ordersCount: 0, saleTotalKop: 0, costTotalKop: 0, owedToFatherKop: 0 };
    expect(reconcile(report, totals).matches).toBe(true);
    expect(reconcile(report, { ...totals, batchesCount: 1 }).matches).toBe(true);
    expect(reconcile(report, { ...totals, batchesCount: 2 })).toEqual({
      matches: false,
      differences: [{ field: "batchesCount", reported: 1, expected: 2 }],
    });
  });
});
