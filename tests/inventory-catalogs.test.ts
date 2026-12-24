import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCatalogService } from "../src/modules/inventory/app/catalog";
import { createInventoryService } from "../src/modules/inventory/app/service";
import { runInTransaction } from "../src/shared/db/unit-of-work";
import { AppError } from "../src/shared/errors";
import { assertBatchInvariant, seedOrder } from "./helpers/inventory-fixtures";
import { makeTestDb, type TestDb } from "./helpers/test-db";

describe("inventory catalogs", () => {
  let t: TestDb;
  const clock = () => new Date("2026-12-24T10:00:00.000Z");
  const cat = () => createCatalogService({ db: t.db, now: clock });
  const inv = () => createInventoryService({ db: t.db, now: clock });

  beforeEach(() => {
    t = makeTestDb();
    seedOrder(t.db, "o1", 1);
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
  const names = (rows: { name: string }[]) => rows.map((r) => r.name);

  describe("AC-62 create", () => {
    it("creates a component, a store and a preset and offers them for choice", () => {
      const fan = cat().createComponent({ name: "Кулер" }).id;
      const controller = cat().createComponent({ name: "Контролер" }).id;
      cat().createStore({ name: "Rozetka" });
      cat().createPreset({
        name: "4 кулери й контролер",
        items: [
          { componentId: fan, quantity: 4 },
          { componentId: controller, quantity: 1 },
        ],
      });
      expect(names(cat().listComponents())).toEqual(["Контролер", "Кулер"]);
      expect(names(cat().listStores())).toEqual(["Rozetka"]);
      const [preset] = cat().listPresets();
      expect(preset.name).toBe("4 кулери й контролер");
      expect(preset.items.map((i) => [i.name, i.quantity])).toEqual([
        ["Кулер", 4],
        ["Контролер", 1],
      ]);
    });

    it("trims the name before saving", () => {
      cat().createStore({ name: "  Rozetka " });
      expect(names(cat().listStores())).toEqual(["Rozetka"]);
    });

    it("returns the composition of one preset", () => {
      const fan = cat().createComponent({ name: "Кулер" }).id;
      const { id } = cat().createPreset({ name: "Набір", items: [{ componentId: fan, quantity: 3 }] });
      expect(cat().getPresetComposition(id)).toEqual([{ componentId: fan, name: "Кулер", quantity: 3 }]);
      expect(errorOf(() => cat().getPresetComposition("nope")).code).toBe("catalog.not_found");
    });
  });

  describe("AC-63 names", () => {
    it.each([
      ["component", (n: string) => cat().createComponent({ name: n })],
      ["store", (n: string) => cat().createStore({ name: n })],
      ["preset", (n: string) => cat().createPreset({ name: n, items: [{ componentId: cat().createComponent({ name: `c-${n}` }).id, quantity: 1 }] })],
    ])("rejects an empty or duplicate %s name on create", (_kind, create) => {
      create("Один");
      expect(errorOf(() => create("")).code).toBe("validation.name");
      expect(errorOf(() => create("  ")).code).toBe("validation.name");
      expect(errorOf(() => create(" Один ")).code).toBe("validation.name");
    });

    it("rejects renaming onto another active record but allows keeping its own name", () => {
      const a = cat().createComponent({ name: "A" }).id;
      cat().createComponent({ name: "B" });
      expect(errorOf(() => cat().renameComponent(a, "B")).code).toBe("validation.name");
      expect(errorOf(() => cat().renameComponent(a, "")).code).toBe("validation.name");
      cat().renameComponent(a, "A");
      cat().renameComponent(a, "A2");
      expect(names(cat().listComponents())).toEqual(["A2", "B"]);
    });

    it("allows a name that only an archived record has", () => {
      const a = cat().createStore({ name: "Old" }).id;
      cat().archiveStore(a);
      cat().createStore({ name: "Old" });
      expect(names(cat().listStores())).toEqual(["Old"]);
    });
  });

  describe("AC-38 threshold", () => {
    it.each(["-1", "2,5", "abc"])("rejects %j and keeps the old value", (raw) => {
      const c = cat().createComponent({ name: "Кулер" }).id;
      cat().setThreshold(c, "5");
      expect(errorOf(() => cat().setThreshold(c, raw)).code).toBe("validation.threshold");
      expect(cat().listComponents()[0].lowStockThreshold).toBe(5);
    });

    it("stores zero and clears the threshold on empty input", () => {
      const c = cat().createComponent({ name: "Кулер" }).id;
      cat().setThreshold(c, "0");
      expect(cat().listComponents()[0].lowStockThreshold).toBe(0);
      cat().setThreshold(c, "");
      expect(cat().listComponents()[0].lowStockThreshold).toBeNull();
    });

    it("can be given when the component is created", () => {
      cat().createComponent({ name: "Кулер", lowStockThreshold: "10" });
      expect(cat().listComponents()[0].lowStockThreshold).toBe(10);
      expect(errorOf(() => cat().createComponent({ name: "X", lowStockThreshold: "-3" })).code).toBe("validation.threshold");
    });
  });

  describe("updateComponent: name and threshold in one go (SCR-11)", () => {
    const get = (id: string) => cat().listComponents({ includeArchived: true }).find((c) => c.id === id)!;

    it("saves both", () => {
      const id = cat().createComponent({ name: "Кулер", lowStockThreshold: 2 }).id;
      cat().updateComponent(id, { name: "Кулер 120", lowStockThreshold: "5" });
      expect(get(id)).toMatchObject({ name: "Кулер 120", lowStockThreshold: 5 });
    });

    it("an empty threshold means none", () => {
      const id = cat().createComponent({ name: "Кулер", lowStockThreshold: 2 }).id;
      cat().updateComponent(id, { name: "Кулер", lowStockThreshold: "" });
      expect(get(id).lowStockThreshold).toBeNull();
    });

    it("a bad threshold changes nothing, not even the name (AC-38)", () => {
      const id = cat().createComponent({ name: "Кулер", lowStockThreshold: 2 }).id;
      expect(errorOf(() => cat().updateComponent(id, { name: "Інший", lowStockThreshold: "1,5" })).code).toBe("validation.threshold");
      expect(get(id)).toMatchObject({ name: "Кулер", lowStockThreshold: 2 });
    });

    it("a duplicate name changes nothing, not even the threshold (AC-63)", () => {
      cat().createComponent({ name: "Контролер" });
      const id = cat().createComponent({ name: "Кулер", lowStockThreshold: 2 }).id;
      expect(errorOf(() => cat().updateComponent(id, { name: "Контролер", lowStockThreshold: "9" })).code).toBe("validation.name");
      expect(get(id)).toMatchObject({ name: "Кулер", lowStockThreshold: 2 });
    });

    it("keeping its own name is not a duplicate; an unknown id is refused", () => {
      const id = cat().createComponent({ name: "Кулер" }).id;
      expect(() => cat().updateComponent(id, { name: "Кулер", lowStockThreshold: "1" })).not.toThrow();
      expect(errorOf(() => cat().updateComponent("nope", { name: "X" })).code).toBe("catalog.not_found");
    });
  });

  describe("AC-73 archiving a component", () => {
    it("is blocked while stock remains", () => {
      const c = cat().createComponent({ name: "Кулер" }).id;
      const s = cat().createStore({ name: "Shop" }).id;
      inv().addBatch({ componentId: c, storeId: s, quantity: 3, unitPriceKop: 100 });
      expect(errorOf(() => cat().archiveComponent(c)).code).toBe("catalog.archive_blocked");
      expect(cat().listComponents()).toHaveLength(1);
    });

    it("is blocked while the component sits in an active preset, then allowed once the preset is archived", () => {
      const c = cat().createComponent({ name: "Кулер" }).id;
      const p = cat().createPreset({ name: "Набір", items: [{ componentId: c, quantity: 1 }] }).id;
      expect(errorOf(() => cat().archiveComponent(c)).code).toBe("catalog.archive_blocked");
      cat().archivePreset(p);
      cat().archiveComponent(c);
      expect(cat().listComponents()).toEqual([]);
    });
  });

  describe("AC-64 used records", () => {
    function usedComponentAndStore() {
      const c = cat().createComponent({ name: "Кулер" }).id;
      const s = cat().createStore({ name: "Shop" }).id;
      inv().addBatch({ componentId: c, storeId: s, quantity: 2, unitPriceKop: 100 });
      runInTransaction(t.db, (uow) => inv().allocate(uow, "o1", [{ componentId: c, quantity: 2 }]));
      return { c, s };
    }

    it("archives a used record, hides it from new choices and keeps its name in history", () => {
      const { c, s } = usedComponentAndStore();
      cat().archiveComponent(c);
      cat().archiveStore(s);
      expect(cat().listComponents()).toEqual([]);
      expect(cat().listStores()).toEqual([]);
      expect(names(cat().listComponents({ includeArchived: true }))).toEqual(["Кулер"]);
      const stock = inv().getStock();
      expect(stock.components.map((x) => x.name)).toEqual(["Кулер"]);
      expect(stock.components[0].batches).toHaveLength(1);
    });

    it("no longer accepts a new batch for an archived component or store", () => {
      const { c, s } = usedComponentAndStore();
      cat().archiveComponent(c);
      cat().archiveStore(s);
      const c2 = cat().createComponent({ name: "Інший" }).id;
      const s2 = cat().createStore({ name: "Інший магазин" }).id;
      expect(errorOf(() => inv().addBatch({ componentId: c, storeId: s2, quantity: 1, unitPriceKop: 1 })).code).toBe("validation.component");
      expect(errorOf(() => inv().addBatch({ componentId: c2, storeId: s, quantity: 1, unitPriceKop: 1 })).code).toBe("validation.store");
    });

    it("blocks deleting a used component or store and says to archive", () => {
      const { c, s } = usedComponentAndStore();
      const e1 = errorOf(() => cat().deleteComponent(c));
      expect(e1.code).toBe("catalog.in_use");
      expect(e1.message).toContain("архів");
      expect(errorOf(() => cat().deleteStore(s)).code).toBe("catalog.in_use");
      expect(cat().listComponents()).toHaveLength(1);
    });

    it("deletes an unused component, store and preset", () => {
      const c = cat().createComponent({ name: "Кулер" }).id;
      const s = cat().createStore({ name: "Shop" }).id;
      const p = cat().createPreset({ name: "Набір", items: [{ componentId: c, quantity: 1 }] }).id;
      cat().deletePreset(p);
      cat().deleteComponent(c);
      cat().deleteStore(s);
      expect(cat().listComponents({ includeArchived: true })).toEqual([]);
      expect(cat().listStores({ includeArchived: true })).toEqual([]);
      expect(cat().listPresets({ includeArchived: true })).toEqual([]);
    });

    it("blocks deleting a component that is still part of a preset", () => {
      const c = cat().createComponent({ name: "Кулер" }).id;
      cat().createPreset({ name: "Набір", items: [{ componentId: c, quantity: 1 }] });
      expect(errorOf(() => cat().deleteComponent(c)).code).toBe("catalog.in_use");
    });

    it("blocks deleting a component an order already references, even without batches", () => {
      const c = cat().createComponent({ name: "Кулер" }).id;
      t.db.$client.prepare("INSERT INTO order_items VALUES ('i1', 'o1', ?, 1)").run(c);
      expect(errorOf(() => cat().deleteComponent(c)).code).toBe("catalog.in_use");
    });

    it("reports a record that does not exist", () => {
      expect(errorOf(() => cat().archiveStore("nope")).code).toBe("catalog.not_found");
      expect(errorOf(() => cat().deleteComponent("nope")).code).toBe("catalog.not_found");
    });
  });

  describe("AC-74 rename", () => {
    it("shows the new name everywhere, including old batches", () => {
      const c = cat().createComponent({ name: "Кулер" }).id;
      const s = cat().createStore({ name: "Shop" }).id;
      inv().addBatch({ componentId: c, storeId: s, quantity: 2, unitPriceKop: 100 });
      cat().renameComponent(c, "Кулер 120 мм");
      cat().renameStore(s, "Магазин");
      expect(inv().getStock().components[0].name).toBe("Кулер 120 мм");
      expect(names(cat().listStores())).toEqual(["Магазин"]);
      expect(t.db.$client.prepare("SELECT count(*) AS n FROM components").get()).toEqual({ n: 1 });
    });

    it("renames a preset without touching its composition", () => {
      const c = cat().createComponent({ name: "Кулер" }).id;
      const p = cat().createPreset({ name: "Набір", items: [{ componentId: c, quantity: 2 }] }).id;
      cat().updatePreset(p, { name: "Новий набір" });
      expect(cat().listPresets()[0]).toMatchObject({ name: "Новий набір", items: [{ quantity: 2 }] });
    });
  });

  describe("presets", () => {
    const comp = (name: string) => cat().createComponent({ name }).id;

    it("needs at least one item, positive integer quantities and no repeated component", () => {
      const c = comp("Кулер");
      expect(errorOf(() => cat().createPreset({ name: "P", items: [] })).code).toBe("validation.items");
      expect(errorOf(() => cat().createPreset({ name: "P", items: [{ componentId: c, quantity: 0 }] })).code).toBe("validation.quantity");
      expect(errorOf(() => cat().createPreset({ name: "P", items: [{ componentId: c, quantity: 1.5 }] })).code).toBe("validation.quantity");
      expect(
        errorOf(() =>
          cat().createPreset({ name: "P", items: [{ componentId: c, quantity: 1 }, { componentId: c, quantity: 2 }] }),
        ).code,
      ).toBe("validation.items");
      expect(cat().listPresets()).toEqual([]);
    });

    it("refuses an archived or unknown component", () => {
      const c = comp("Кулер");
      cat().archiveComponent(c);
      expect(errorOf(() => cat().createPreset({ name: "P", items: [{ componentId: c, quantity: 1 }] })).code).toBe("validation.component");
      expect(errorOf(() => cat().createPreset({ name: "P", items: [{ componentId: "nope", quantity: 1 }] })).code).toBe("validation.component");
    });

    it("replaces the composition on update and keeps the old one when the update is invalid", () => {
      const a = comp("A");
      const b = comp("B");
      const p = cat().createPreset({ name: "P", items: [{ componentId: a, quantity: 1 }] }).id;
      cat().updatePreset(p, { items: [{ componentId: b, quantity: 5 }] });
      expect(cat().getPresetComposition(p)).toEqual([{ componentId: b, name: "B", quantity: 5 }]);
      expect(errorOf(() => cat().updatePreset(p, { items: [{ componentId: b, quantity: 0 }] })).code).toBe("validation.quantity");
      expect(cat().getPresetComposition(p)).toEqual([{ componentId: b, name: "B", quantity: 5 }]);
    });

    it("archived presets leave the default list", () => {
      const c = comp("Кулер");
      const p = cat().createPreset({ name: "P", items: [{ componentId: c, quantity: 1 }] }).id;
      cat().archivePreset(p);
      expect(cat().listPresets()).toEqual([]);
      expect(cat().listPresets({ includeArchived: true })).toHaveLength(1);
    });
  });
});
