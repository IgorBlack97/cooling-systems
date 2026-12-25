import type { PartKind } from "@/shared/lib/parts";
import type { PriceMode } from "@/shared/money";

// Units of one batch held by an order, with a copy of the batch data.
export type OrderPart = {
  batchId: number;
  kind: PartKind;
  name: string;
  shop: string | null;
  priceMode: PriceMode;
  priceAmount: string;
  batchQuantity: number;
  quantity: number;
};

export type PartRequest = { batchId: number; quantity: number };

export type Shortage = { batchId: number; available: number };
