import { getDb } from "../../../shared/db/instance";
import { createInventoryService, type InventoryService } from "./service";

export type {
  AddBatchInput,
  AllocationItem,
  AllocationSuggestion,
  ComponentStock,
  InventoryService,
  PlacedLine,
  StockBatch,
  StockOverview,
  UpdateBatchInput,
} from "./service";

/** The public surface of the inventory module, bound to the process database. */
export function inventory(): InventoryService {
  return createInventoryService({ db: getDb() });
}
