import type { Batch, OrderPart } from "@/modules/inventory";

// A batch the order form can take parts from.
export type PartOption = Pick<OrderPart, "batchId" | "kind" | "name" | "priceMode" | "priceAmount" | "batchQuantity"> & {
  available: number;
};

// `held` are the lines of the order being edited: they keep their copied price.
export function partOptions(batches: readonly Batch[], held: readonly OrderPart[]): PartOption[] {
  const heldById = new Map(held.map((part) => [part.batchId, part]));
  const option = (part: Omit<PartOption, "available">, available: number): PartOption => ({
    batchId: part.batchId,
    kind: part.kind,
    name: part.name,
    priceMode: part.priceMode,
    priceAmount: part.priceAmount,
    batchQuantity: part.batchQuantity,
    available,
  });

  const options = batches.map((batch) => {
    const own = heldById.get(batch.id);
    heldById.delete(batch.id);
    return own
      ? option(own, batch.remaining + own.quantity)
      : option({ ...batch, batchId: batch.id, batchQuantity: batch.quantity }, batch.remaining);
  });
  // Batches deleted after the order gave its parts back.
  return [...options, ...[...heldById.values()].map((part) => option(part, part.quantity))];
}
