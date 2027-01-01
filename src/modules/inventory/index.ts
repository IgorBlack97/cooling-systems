// Public API of the inventory module: other modules import only from here.
export {
  createBatch,
  deleteBatch,
  readBatchHistory,
  receiveBatch,
  setBatchWrittenOff,
  updateBatch,
} from "./actions/batch-actions";
export { listBatches } from "./data/batches";
export type { Batch, StockBatch } from "./domain/batch";
export { StockView } from "./ui/stock-view";
export { getOrderParts, returnOrderParts, setOrderParts } from "./data/order-parts";
export { type BatchFact, listBatchFacts, listPartFacts, type PartFact } from "./data/facts";
export type { OrderPart, PartRequest, Shortage } from "./domain/order-part";
