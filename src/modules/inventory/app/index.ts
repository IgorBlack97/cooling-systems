import { getDb } from "../../../shared/db/instance";
import { type CatalogService, createCatalogService } from "./catalog";
import { createInventoryService, type InventoryService } from "./service";

// Factories for callers that bring their own database handle (other modules, tests).
export { createCatalogService } from "./catalog";
export { createInventoryService } from "./service";

// Parsing of form text is a domain rule; pages and actions reach it through the app layer.
export { parseQuantity, parseUnitPriceKop } from "../domain/parse";
export { IMPORT_UNDATED_DATE, type ImportBatchRow } from "./import-batches";
export type { AllocationLine, AllocationPick } from "../domain/allocation";
export type { CatalogService, PresetItemInput, PresetView } from "./catalog";
export type {
  AddBatchInput,
  AllocationItem,
  AllocationSuggestion,
  ComponentStock,
  InventoryService,
  OrderAllocationRow,
  PlacedLine,
  StockBatch,
  StockOverview,
  UpdateBatchInput,
} from "./service";

/** The public surface of the inventory module (stock and catalogs), bound to the process database. */
export function inventory(): InventoryService & CatalogService {
  const db = getDb();
  return { ...createInventoryService({ db }), ...createCatalogService({ db }) };
}
