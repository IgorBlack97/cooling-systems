// Public API of the inventory module: other modules import only from here.
export { createBatch, deleteBatch, setRemaining, updateBatch } from "./actions/batch-actions";
export { listBatches } from "./data/batches";
export type { Batch, StockBatch } from "./domain/batch";
export { StockView } from "./ui/stock-view";
