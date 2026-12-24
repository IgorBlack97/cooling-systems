import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCatalogService } from "../src/modules/inventory/app/catalog";
import { createInventoryService } from "../src/modules/inventory/app/service";
import { createOrdersReadService } from "../src/modules/orders/app/read";
import { createOrderSourcesService } from "../src/modules/orders/app/sources";
import { createSettingsService } from "../src/modules/orders/app/settings";
import { runInTransaction } from "../src/shared/db/unit-of-work";
import { AppError } from "../src/shared/errors";
import { seedComponent, seedStore } from "./helpers/inventory-fixtures";
import { seedOrderRow, seedSourceRow } from "./helpers/orders-fixtures";
import { makeTestDb, type TestDb } from "./helpers/test-db";

describe("orders: read side, settings, sources", () => {
  let t: TestDb;
  const clock = () => new Date("2026-12-24T12:00:00.000Z");
  const settings = () => createSettingsService({ db: t.db, now: clock });
  const sources = () => createOrderSourcesService({ db: t.db, now: clock });
  const read = () => createOrdersReadService({ db: t.db });
  const inv = () => createInventoryService({ db: t.db, now: clock });

  beforeEach(() => {
    t = makeTestDb();
    seedSourceRow(t.db, "prom", "Prom");
  });
  afterEach(() => t.cleanup());

  const errorOf = (fn: () => unknown): AppError => {
    try {
      fn();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      return e as AppError;
    }
    throw new Error("expected an AppError");
  };

  describe("AC-48 / AC-76 settings", () => {
    it("starts with the seeded 0,93 and 0", () => {
      expect(settings().getSettings()).toEqual({ taxCoeffHundredths: 93, pricePerGramKop: 0 });
    });

    it("saves a valid coefficient and price per gram", () => {
      settings().saveSettings({ taxCoeff: "0,92", pricePerGram: "0,65" });
      expect(settings().getSettings()).toEqual({ taxCoeffHundredths: 92, pricePerGramKop: 65 });
    });

    it.each(["0", "1,01", "0,925", "abc", ""])("blocks coefficient %j and keeps the old values", (taxCoeff) => {
      expect(errorOf(() => settings().saveSettings({ taxCoeff, pricePerGram: "1" })).code).toBe("validation.tax_coeff");
      expect(settings().getSettings()).toEqual({ taxCoeffHundredths: 93, pricePerGramKop: 0 });
    });

    it.each(["-1", "0,655", "x", ""])("blocks price per gram %j and keeps the old values", (pricePerGram) => {
      expect(errorOf(() => settings().saveSettings({ taxCoeff: "0,9", pricePerGram })).code).toBe("validation.price_per_gram");
      expect(settings().getSettings()).toEqual({ taxCoeffHundredths: 93, pricePerGramKop: 0 });
    });

    it("never rewrites existing orders", () => {
      seedOrderRow(t.db, { id: "o1", number: 1, sourceId: "prom", saleKop: 170000, netKop: 78100 });
      settings().saveSettings({ taxCoeff: "0,5", pricePerGram: "9" });
      expect(t.db.$client.prepare("SELECT tax_coeff_hundredths AS c, net_profit_kop AS n FROM orders").get()).toEqual({ c: 93, n: 78100 });
    });

    it("accepts a coefficient of exactly 1", () => {
      settings().saveSettings({ taxCoeff: "1", pricePerGram: "0" });
      expect(settings().getSettings().taxCoeffHundredths).toBe(100);
    });
  });

  describe("AC-62 / AC-63 / AC-64 sources", () => {
    it("creates a source and offers it for new orders", () => {
      sources().createSource({ name: " OLX " });
      expect(sources().listSources().map((s) => s.name)).toEqual(["OLX", "Prom"]);
    });

    it("rejects an empty or duplicate name on create and rename", () => {
      expect(errorOf(() => sources().createSource({ name: "" })).code).toBe("validation.name");
      expect(errorOf(() => sources().createSource({ name: "Prom" })).code).toBe("validation.name");
      const olx = sources().createSource({ name: "OLX" }).id;
      expect(errorOf(() => sources().renameSource(olx, "Prom")).code).toBe("validation.name");
      expect(errorOf(() => sources().renameSource(olx, " ")).code).toBe("validation.name");
      sources().renameSource(olx, "OLX");
    });

    it("allows an archived record's name again", () => {
      sources().archiveSource("prom");
      sources().createSource({ name: "Prom" });
      expect(sources().listSources().map((s) => s.name)).toEqual(["Prom"]);
    });

    it("renaming a used source shows the new name in old orders (AC-74)", () => {
      seedOrderRow(t.db, { id: "o1", number: 1, sourceId: "prom" });
      sources().renameSource("prom", "Prom.ua");
      expect(read().getOrder("o1").sourceName).toBe("Prom.ua");
    });

    it("archives a used source, hides it from new choices and keeps its name in history", () => {
      seedOrderRow(t.db, { id: "o1", number: 1, sourceId: "prom" });
      sources().archiveSource("prom");
      expect(sources().listSources()).toEqual([]);
      expect(sources().listSources({ includeArchived: true })).toHaveLength(1);
      expect(read().getOrder("o1").sourceName).toBe("Prom");
    });

    it("blocks deleting a used source and says to archive; deletes an unused one", () => {
      seedOrderRow(t.db, { id: "o1", number: 1, sourceId: "prom" });
      const err = errorOf(() => sources().deleteSource("prom"));
      expect(err.code).toBe("catalog.in_use");
      expect(err.message).toContain("архів");
      const olx = sources().createSource({ name: "OLX" }).id;
      sources().deleteSource(olx);
      expect(sources().listSources().map((s) => s.name)).toEqual(["Prom"]);
    });

    it("reports a missing source", () => {
      expect(errorOf(() => sources().archiveSource("nope")).code).toBe("catalog.not_found");
    });
  });

  describe("AC-23 tracking number search", () => {
    it("finds both orders that share a tracking number, imported ones included", () => {
      seedOrderRow(t.db, { id: "o1", number: 1, sourceId: "prom", tracking: "20450000000001" });
      seedOrderRow(t.db, { id: "o2", number: 2, sourceId: "prom", tracking: "20450000000001", origin: "imported" });
      seedOrderRow(t.db, { id: "o3", number: 3, sourceId: "prom", tracking: "20450000000002" });
      const found = read().listOrders({ trackingNumber: " 20450000000001 " });
      expect(found.map((o) => o.orderNumber)).toEqual([2, 1]);
    });

    it("lists everything newest first without a filter, and nothing for an unknown number", () => {
      seedOrderRow(t.db, { id: "o1", number: 1, sourceId: "prom" });
      seedOrderRow(t.db, { id: "o2", number: 2, sourceId: "prom", cancelled: true });
      expect(read().listOrders().map((o) => [o.orderNumber, o.cancelled])).toEqual([[2, true], [1, false]]);
      expect(read().listOrders({ trackingNumber: "nope" })).toEqual([]);
    });

    it("an empty search string means no filter", () => {
      seedOrderRow(t.db, { id: "o1", number: 1, sourceId: "prom" });
      expect(read().listOrders({ trackingNumber: "  " })).toHaveLength(1);
    });
  });

  describe("AC-37 sales totals", () => {
    it("leaves a cancelled order out of what was sold and never returns the loss", () => {
      seedOrderRow(t.db, { id: "o1", number: 1, sourceId: "prom", saleKop: 170000, paid: true });
      seedOrderRow(t.db, { id: "o2", number: 2, sourceId: "prom", saleKop: 50000 });
      seedOrderRow(t.db, { id: "o3", number: 3, sourceId: "prom", saleKop: 99900, paid: true, cancelled: true, lossKop: 12000 });
      const totals = read().getSalesTotals();
      expect(totals).toEqual({ soldKop: 220000, paidKop: 170000 });
      expect(Object.keys(totals).sort()).toEqual(["paidKop", "soldKop"]);
    });

    it("is zero on an empty database", () => {
      expect(read().getSalesTotals()).toEqual({ soldKop: 0, paidKop: 0 });
    });
  });

  describe("getOrder and getOrderSummaries", () => {
    it("returns the kit and its allocations through the inventory app", () => {
      seedComponent(t.db, "fan", "Кулер");
      seedStore(t.db, "shop");
      const { batchId } = inv().addBatch({ componentId: "fan", storeId: "shop", purchaseDate: "2026-12-01", quantity: 5, unitPriceKop: 8500 });
      seedOrderRow(t.db, { id: "o1", number: 1, sourceId: "prom", customer: "Іван", saleKop: 170000 });
      t.db.$client.prepare("INSERT INTO order_items VALUES ('i1', 'o1', 'fan', 3)").run();
      runInTransaction(t.db, (uow) => inv().allocate(uow, "o1", [{ componentId: "fan", quantity: 3 }]));

      const order = read().getOrder("o1");
      expect(order).toMatchObject({ id: "o1", orderNumber: 1, customerName: "Іван", sourceName: "Prom", saleAmountKop: 170000 });
      expect(order.items).toEqual([{ componentId: "fan", name: "Кулер", quantity: 3 }]);
      expect(order.allocations).toEqual([
        expect.objectContaining({ batchId, componentId: "fan", componentName: "Кулер", quantity: 3, unitPriceKop: 8500, released: false }),
      ]);
    });

    it("keeps released allocations visible and marked", () => {
      seedComponent(t.db, "fan", "Кулер");
      seedStore(t.db, "shop");
      inv().addBatch({ componentId: "fan", storeId: "shop", quantity: 5, unitPriceKop: 100 });
      seedOrderRow(t.db, { id: "o1", number: 1, sourceId: "prom" });
      runInTransaction(t.db, (uow) => inv().allocate(uow, "o1", [{ componentId: "fan", quantity: 2 }]));
      runInTransaction(t.db, (uow) => inv().releaseAllocations(uow, "o1"));
      expect(read().getOrder("o1").allocations.map((a) => a.released)).toEqual([true]);
    });

    it("reports an unknown order", () => {
      expect(errorOf(() => read().getOrder("nope")).code).toBe("order.not_found");
    });

    it("gives numbers and customers for a set of ids, ignoring unknown ids", () => {
      seedOrderRow(t.db, { id: "o1", number: 7, sourceId: "prom", customer: "Іван" });
      seedOrderRow(t.db, { id: "o2", number: 8, sourceId: "prom" });
      expect(read().getOrderSummaries(["o2", "o1", "ghost"])).toEqual([
        { id: "o1", orderNumber: 7, customerName: "Іван" },
        { id: "o2", orderNumber: 8, customerName: null },
      ]);
      expect(read().getOrderSummaries([])).toEqual([]);
    });
  });

  it("shares the catalog names with orders items through the inventory catalog", () => {
    const cat = createCatalogService({ db: t.db, now: clock });
    const c = cat.createComponent({ name: "Контролер" }).id;
    seedOrderRow(t.db, { id: "o1", number: 1, sourceId: "prom" });
    t.db.$client.prepare("INSERT INTO order_items VALUES ('i1', 'o1', ?, 1)").run(c);
    cat.renameComponent(c, "Контролер T1");
    expect(read().getOrder("o1").items[0].name).toBe("Контролер T1");
  });
});
