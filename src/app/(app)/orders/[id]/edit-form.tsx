"use client";

import type { PickerBatch } from "../../../_components/ui/batch-picker";
import { OrderForm } from "../new/order-form";
import { type OrderFormState, toOrderPatch } from "../../../_lib/order-form";
import { updateOrderAction } from "./actions";

export type EditFormProps = {
  orderId: string;
  initial: OrderFormState;
  /** After shipping, or imported: only the fields change (AC-22, AC-52). */
  limited: boolean;
  /** Imported: the sale amount and the tax flag are locked (AC-40, AC-51). */
  moneyLocked?: boolean;
  components: { id: string; name: string }[];
  sources: { id: string; name: string }[];
  /** Batches of each component with their own pieces counted as back on the shelf. */
  batches: Record<string, PickerBatch[]>;
};

/** SCR-07 edit: the order form of SCR-06 filled with the order, saving through `updateOrderAction`. */
export function EditForm({ orderId, initial, limited, moneyLocked = false, components, sources, batches }: EditFormProps) {
  return (
    <OrderForm
      components={components}
      presets={[]}
      sources={sources}
      batches={batches}
      initialPresetId=""
      edit={{ orderId, initial, limited, moneyLocked, cancelHref: `/orders/${orderId}`, save: (state) => updateOrderAction(orderId, toOrderPatch(state, { limited })) }}
    />
  );
}
