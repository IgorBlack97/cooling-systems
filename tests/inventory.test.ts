import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInventoryService } from "../src/modules/inventory/app/service";
import { runInTransaction } from "../src/shared/db/unit-of-work";
import { AppError } from "../src/shared/errors";
import { assertBatchInvariant, seedComponent, seedOrder, seedStore } from "./helpers/inventory-fixtures";
import { makeTestDb, type TestDb } from "./helpers/test-db";

describe("inventory scenarios", () => {
  let t: TestDb;
  let clock: Date;
  const inv = () => createInventoryService({ db: t.db, now: () => clock });

  beforeEach(() => {
    t = makeTestDb();
    clock = new Date("2026-12-24T10:00:00.000Z");
    seedComponent(t.db, "fan", "Кулер");
    seedComponent(t.db, "psu", "Блок живлення");
    seedStore(t.db, "shop", "Магазин");
    for (let i = 1; i <= 9; i++) seedOrder(t.db, `o${i}`, i);
  });
  afterEach(() => {
    assertBatchInvariant(t.db);
    t.cleanup();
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
  const add = (over: Partial<Parameters<ReturnType<typeof inv>["addBatch"]>[0]> = {}) =>
    inv().addBatch({ componentId: "fan", storeId: "shop", purchaseDate: "2026-12-01", quantity: 10, unitPriceKop: 8500, ...over });
  const allocate = (orderId: string, componentId: string, quantity: number, picks?: { batchId: string; quantity: number }[]) =>
    runInTransaction(t.db, (uow) => inv().allocate(uow, orderId, [{ componentId, quantity, picks }]));
  const batchCount = () => (t.db.$client.prepare("SELECT count(*) AS n FROM batches").get() as { n: number }).n;

  describe("AC-05 add a batch", () => {
    it("creates a batch with full remainder and raises purchased by quantity × price", () => {
      const { batchId } = add({ quantity: 20 });
      const stock = inv().getStock();
      const fan = stock.components.find((c) => c.componentId === "fan")!;
      expect(fan.remaining).toBe(20);
      expect(fan.purchasedKop).toBe(170000);
      expect(fan.batches[0]).toMatchObject({ id: batchId, remaining: 20, purchaseDate: "2026-12-01", storeId: "shop" });
      expect(stock.totalPurchasedKop).toBe(170000);
    });

    it("defaults the purchase date to today in Kyiv time", () => {
      clock = new Date("2026-12-24T22:30:00.000Z"); // already 25 December in Kyiv (UTC+2)
      const { batchId } = add({ purchaseDate: undefined });
      const row = t.db.$client.prepare("SELECT purchase_date AS d FROM batches WHERE id = ?").get(batchId) as { d: string };
      expect(row.d).toBe("2026-12-25");
    });

    it("lists a component without batches with zero stock", () => {
      const psu = inv().getStock().components.find((c) => c.componentId === "psu")!;
      expect(psu).toMatchObject({ remaining: 0, purchasedKop: 0, batches: [] });
    });
  });

  describe("review G3 (AC-59, AC-07): an archived store of the batch does not block editing it", () => {
    it("saves a new price when the unchanged store was archived, but refuses a move to an archived store", () => {
      seedStore(t.db, "other", "Інший");
      const { batchId } = add();
      t.db.$client.prepare("UPDATE stores SET archived_at = ? WHERE id IN ('shop', 'other')").run("2026-12-20T00:00:00.000Z");
      inv().updateBatch(batchId, { unitPriceKop: 9000, storeId: "shop" });
      expect(t.db.$client.prepare("SELECT unit_price_kop AS p, store_id AS s FROM batches WHERE id = ?").get(batchId)).toEqual({ p: 9000, s: "shop" });
      expect(errorOf(() => inv().updateBatch(batchId, { storeId: "other" })).code).toBe("validation.store");
    });
  });

  describe("AC-06 validation", () => {
    it.each([0, -3, 1.5])("blocks quantity %s and saves nothing", (quantity) => {
      expect(errorOf(() => add({ quantity })).code).toBe("validation.quantity");
      expect(batchCount()).toBe(0);
    });

    it("blocks a negative price and saves nothing", () => {
      expect(errorOf(() => add({ unitPriceKop: -1 })).code).toBe("validation.unit_price");
      expect(batchCount()).toBe(0);
    });

    it("requires a store for a new batch", () => {
      expect(errorOf(() => add({ storeId: undefined as unknown as string })).code).toBe("validation.store");
      expect(errorOf(() => add({ storeId: "nope" })).code).toBe("validation.store");
    });

    it("requires an existing component and a valid date", () => {
      expect(errorOf(() => add({ componentId: "nope" })).code).toBe("validation.component");
      expect(errorOf(() => add({ purchaseDate: "01.12.2026" })).code).toBe("validation.purchase_date");
    });
  });

  describe("AC-07 quantity below what was written off", () => {
    it("is blocked and leaves the batch untouched", () => {
      const { batchId } = add({ quantity: 10 });
      allocate("o1", "fan", 8);
      expect(errorOf(() => inv().updateBatch(batchId, { initialQuantity: 5 })).code).toBe("batch.negative_remaining");
      const fan = inv().getStock().components.find((c) => c.componentId === "fan")!;
      expect(fan.batches[0].initialQuantity).toBe(10);
      expect(fan.remaining).toBe(2);
    });

    it("allows going down to exactly the written-off quantity", () => {
      const { batchId } = add({ quantity: 10 });
      allocate("o1", "fan", 8);
      inv().updateBatch(batchId, { initialQuantity: 8 });
      expect(inv().getStock().components[0].remaining).toBe(0);
    });
  });

  describe("AC-08/AC-11/AC-12/AC-60 allocation", () => {
    it("splits FIFO between batches and snapshots prices (AC-08)", () => {
      const older = add({ quantity: 2, unitPriceKop: 8500 }).batchId;
      const newer = add({ purchaseDate: "2026-12-05", quantity: 10, unitPriceKop: 9500 }).batchId;
      const result = allocate("o1", "fan", 3);
      expect(result.costKop).toBe(26500);
      expect(result.lines.map((l) => [l.batchId, l.quantity, l.unitPriceKop])).toEqual([
        [older, 2, 8500],
        [newer, 1, 9500],
      ]);
      const rows = t.db.$client.prepare("SELECT batch_id, quantity, unit_price_kop FROM allocations WHERE order_id = 'o1'").all();
      expect(rows).toHaveLength(2);
    });

    it("keeps the allocation price after the batch price can no longer change", () => {
      add({ quantity: 5, unitPriceKop: 8500 });
      allocate("o1", "fan", 1);
      const row = t.db.$client.prepare("SELECT unit_price_kop AS p FROM allocations").get() as { p: number };
      expect(row.p).toBe(8500);
    });

    it("costs by the manually chosen batch, not the oldest (AC-11)", () => {
      add({ quantity: 5, unitPriceKop: 8500 });
      const newer = add({ purchaseDate: "2026-12-09", quantity: 5, unitPriceKop: 9500 }).batchId;
      const result = allocate("o1", "fan", 2, [{ batchId: newer, quantity: 2 }]);
      expect(result.costKop).toBe(19000);
    });

    it("suggests the earlier purchase date first even if entered later (AC-60)", () => {
      const b = add({ purchaseDate: "2026-12-10" }).batchId; // entered first (smaller id)
      const a = add({ purchaseDate: "2026-12-01" }).batchId; // entered later, but older purchase
      expect(inv().suggestAllocation("fan", 1).lines[0].batchId).toBe(a);
      expect(a > b).toBe(true);
    });

    it("breaks date ties by entry order (AC-60)", () => {
      const first = add({ purchaseDate: "2026-12-01" }).batchId;
      add({ purchaseDate: "2026-12-01" });
      expect(inv().suggestAllocation("fan", 1).lines[0].batchId).toBe(first);
    });

    it("does not offer an exhausted batch and suggests a top-up from another batch (AC-12)", () => {
      const exhausted = add({ purchaseDate: "2026-11-01", quantity: 2 }).batchId;
      allocate("o1", "fan", 2);
      const one = add({ purchaseDate: "2026-11-05", quantity: 1 }).batchId;
      const five = add({ purchaseDate: "2026-11-10", quantity: 5 }).batchId;
      const plan = inv().suggestAllocation("fan", 3, [{ batchId: one, quantity: 1 }]);
      expect(plan.lines.map((l) => l.batchId)).toEqual([one]);
      expect(plan.missing).toBe(2);
      expect(plan.topUp.map((l) => [l.batchId, l.quantity])).toEqual([[five, 2]]);
      expect(plan.topUp.some((l) => l.batchId === exhausted)).toBe(false);
      expect(inv().suggestAllocation("fan", 1).lines[0].batchId).toBe(one);
    });

    it("writes nothing when asked only to suggest", () => {
      add();
      inv().suggestAllocation("fan", 3);
      expect(t.db.$client.prepare("SELECT count(*) AS n FROM allocations").get()).toEqual({ n: 0 });
    });

    it("rejects an incomplete manual selection when allocating for real", () => {
      const one = add({ quantity: 1 }).batchId;
      add({ purchaseDate: "2026-12-02", quantity: 5 });
      expect(errorOf(() => allocate("o1", "fan", 3, [{ batchId: one, quantity: 1 }])).code).toBe("stock.insufficient");
      expect(t.db.$client.prepare("SELECT count(*) AS n FROM allocations").get()).toEqual({ n: 0 });
    });

    it("throws stock.insufficient with the missing count and rolls the whole transaction back (AC-10)", () => {
      add({ quantity: 5 });
      add({ componentId: "psu", quantity: 2 });
      const err = errorOf(() =>
        runInTransaction(t.db, (uow) =>
          inv().allocate(uow, "o1", [
            { componentId: "fan", quantity: 3 },
            { componentId: "psu", quantity: 3 },
          ]),
        ),
      );
      expect(err.code).toBe("stock.insufficient");
      expect(err.message).toContain("1");
      expect(t.db.$client.prepare("SELECT count(*) AS n FROM allocations").get()).toEqual({ n: 0 });
    });
  });

  describe("release", () => {
    it("marks active allocations released, keeps the rows and frees the stock", () => {
      add({ quantity: 5 });
      allocate("o1", "fan", 3);
      runInTransaction(t.db, (uow) => inv().releaseAllocations(uow, "o1"));
      expect(t.db.$client.prepare("SELECT count(*) AS n, count(released_at) AS r FROM allocations").get()).toEqual({ n: 1, r: 1 });
      expect(inv().getStock().components.find((c) => c.componentId === "fan")!.remaining).toBe(5);
    });

    it("returns the pieces to the very same batches", () => {
      const older = add({ quantity: 2 }).batchId;
      const newer = add({ purchaseDate: "2026-12-05", quantity: 5 }).batchId;
      allocate("o1", "fan", 3);
      runInTransaction(t.db, (uow) => inv().releaseAllocations(uow, "o1"));
      const batches = inv().getStock().components.find((c) => c.componentId === "fan")!.batches;
      expect(batches.map((b) => [b.id, b.remaining])).toEqual([[older, 2], [newer, 5]]);
    });

    it("is idempotent", () => {
      add({ quantity: 5 });
      allocate("o1", "fan", 3);
      runInTransaction(t.db, (uow) => inv().releaseAllocations(uow, "o1"));
      const again = runInTransaction(t.db, (uow) => inv().releaseAllocations(uow, "o1"));
      expect(again).toEqual([]);
      expect(inv().getStock().components.find((c) => c.componentId === "fan")!.remaining).toBe(5);
    });

    it("only touches the given order", () => {
      add({ quantity: 10 });
      allocate("o1", "fan", 3);
      allocate("o2", "fan", 2);
      runInTransaction(t.db, (uow) => inv().releaseAllocations(uow, "o1"));
      expect(inv().getStock().components.find((c) => c.componentId === "fan")!.remaining).toBe(8);
    });
  });

  describe("AC-58 a used batch is frozen", () => {
    it("blocks price, date and delete even after the allocation was released", () => {
      const { batchId } = add({ quantity: 5 });
      allocate("o1", "fan", 2);
      runInTransaction(t.db, (uow) => inv().releaseAllocations(uow, "o1"));
      expect(errorOf(() => inv().updateBatch(batchId, { unitPriceKop: 9000 })).code).toBe("batch.used");
      expect(errorOf(() => inv().updateBatch(batchId, { purchaseDate: "2026-11-01" })).code).toBe("batch.used");
      expect(errorOf(() => inv().deleteBatch(batchId)).code).toBe("batch.used");
      expect(batchCount()).toBe(1);
    });

    it("treats an imported batch with written-off pieces as used", () => {
      const id = "imported-batch";
      t.db.$client.prepare("INSERT INTO batches VALUES (?, 'fan', NULL, '2026-01-01', 10, 5000, 4, ?, ?)").run(id, "2026-12-24T00:00:00.000Z", "2026-12-24T00:00:00.000Z");
      expect(errorOf(() => inv().updateBatch(id, { unitPriceKop: 6000 })).code).toBe("batch.used");
      expect(errorOf(() => inv().deleteBatch(id)).code).toBe("batch.used");
      expect(inv().getStock().components.find((c) => c.componentId === "fan")!.remaining).toBe(6);
    });
  });

  describe("AC-59 an unused batch is editable", () => {
    it("recalculates purchased and the FIFO order after a price or date change", () => {
      const a = add({ purchaseDate: "2026-12-01", quantity: 10, unitPriceKop: 8500 }).batchId;
      const b = add({ purchaseDate: "2026-12-05", quantity: 10, unitPriceKop: 8500 }).batchId;
      inv().updateBatch(a, { unitPriceKop: 9000, purchaseDate: "2026-12-09" });
      const fan = inv().getStock().components.find((c) => c.componentId === "fan")!;
      expect(fan.purchasedKop).toBe(10 * 9000 + 10 * 8500);
      expect(fan.batches.map((x) => x.id)).toEqual([b, a]);
    });

    it("can be deleted", () => {
      const { batchId } = add();
      inv().deleteBatch(batchId);
      expect(batchCount()).toBe(0);
    });

    it("reports a missing batch", () => {
      expect(errorOf(() => inv().deleteBatch("nope")).code).toBe("batch.not_found");
      expect(errorOf(() => inv().updateBatch("nope", { unitPriceKop: 1 })).code).toBe("batch.not_found");
    });
  });

  it("keeps exhausted batches in the stock list", () => {
    add({ quantity: 2 });
    allocate("o1", "fan", 2);
    const fan = inv().getStock().components.find((c) => c.componentId === "fan")!;
    expect(fan.batches).toHaveLength(1);
    expect(fan.batches[0].remaining).toBe(0);
  });
});
