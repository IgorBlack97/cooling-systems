import type { Db } from "../../../shared/db/client";
import { createCatalogService, createInventoryService } from "../../inventory/app";
import { createOrdersReadService } from "../../orders/app/read";
import { computeKits } from "../domain/kits";
import { selectLowStock } from "../domain/low-stock";

export type Dashboard = {
  stock: { componentId: string; name: string; remaining: number }[];
  purchasedKop: number;
  soldKop: number;
  paidKop: number;
  kits: { presetId: string; name: string; kits: number; limitingComponent: { componentId: string; name: string } | null }[];
  lowStock: { componentId: string; name: string; remaining: number; threshold: number }[];
};

export type DashboardDeps = { db: Db };

/**
 * Read-only: every number comes from the public `app` of inventory and orders, no business rule lives here
 * beyond the two pure functions of `domain`. The loss of a cancelled order is never part of the result (AC-37).
 */
export function createDashboardService({ db }: DashboardDeps) {
  const inventory = createInventoryService({ db });
  const catalog = createCatalogService({ db });
  const sales = createOrdersReadService({ db });

  return {
    getDashboard(): Dashboard {
      const overview = inventory.getStock();
      const remaining = new Map(overview.components.map((c) => [c.componentId, c.remaining]));
      const names = Object.fromEntries(overview.components.map((c) => [c.componentId, c.name]));
      const { soldKop, paidKop } = sales.getSalesTotals();

      return {
        stock: overview.components.map((c) => ({ componentId: c.componentId, name: c.name, remaining: c.remaining })),
        purchasedKop: overview.totalPurchasedKop,
        soldKop,
        paidKop,
        kits: catalog.listPresets().map((preset) => ({
          presetId: preset.id,
          name: preset.name,
          ...computeKits(preset.items, remaining, names),
        })),
        // An archived component can no longer be bought, so it is never "running low" (AC-36, AC-64).
        lowStock: selectLowStock(overview.components.filter((c) => !c.archived)),
      };
    },
  };
}

export type DashboardService = ReturnType<typeof createDashboardService>;
