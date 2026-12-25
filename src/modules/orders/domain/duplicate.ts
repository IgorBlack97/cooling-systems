import type { OrderPart } from "@/modules/inventory";
import { PART_KINDS } from "@/shared/lib/parts";
import { newOrderValues, orderValues, type Rates, type SavedOrder } from "./form";
import type { OrderStatus } from "./order";
import type { OrderInput } from "./order-schema";
import type { PartOption } from "./part-options";
import type { MissingParts } from "./preset-fill";

// A new order for the same kit: the customer, the TTN and one-off sums stay behind,
// and the rates come from the settings, as in any new order.
export function duplicateValues(
  order: SavedOrder & { status: OrderStatus },
  held: readonly OrderPart[],
  options: readonly PartOption[],
  rates: Rates,
): { values: OrderInput; missing: MissingParts } {
  const { kitName, kitCount, weightGrams, salePrice, taxExempt } = orderValues(order, held);
  const available = new Map(options.map((option) => [option.batchId, option.available]));
  // The same batches, as far as they last: another batch may be another model.
  const lines = held.map(({ batchId, kind, quantity }) => {
    const taken = Math.min(quantity, available.get(batchId) ?? 0);
    return { batchId, kind, taken, lacking: quantity - taken };
  });

  return {
    values: {
      ...newOrderValues(rates),
      kitName,
      kitCount,
      weightGrams,
      // Cancelling has zeroed the price, so it says nothing about the kit.
      salePrice: order.status === "cancelled" ? "" : salePrice,
      taxExempt,
      parts: lines.flatMap(({ batchId, taken }) => (taken > 0 ? [{ batchId, quantity: String(taken) }] : [])),
    },
    missing: PART_KINDS.flatMap((kind) => {
      const quantity = lines.reduce((sum, line) => sum + (line.kind === kind ? line.lacking : 0), 0);
      return quantity > 0 ? [{ kind, quantity }] : [];
    }),
  };
}
