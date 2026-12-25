import type { OrderInput, OrderPatch } from "../../modules/orders/app";
import { kopToInput } from "./format";

/** One kit line of the order form; the quantity stays text while it is typed. */
export type KitRow = { componentId: string; quantity: string; manual: boolean; picks: Record<string, number> };

export type OrderFormState = {
  presetId: string;
  kit: KitRow[];
  printWeight: string;
  saleAmount: string;
  sourceId: string;
  customerName: string;
  trackingNumber: string;
  taxExempt: boolean;
};

export function kitFromPreset(items: readonly { componentId: string; quantity: number }[]): KitRow[] {
  return items.map((i) => ({ componentId: i.componentId, quantity: String(i.quantity), manual: false, picks: {} }));
}

/** Changing the stock or the quantity of a component drops its manual batch choice: FIFO is proposed again. */
export function resetPicks(kit: readonly KitRow[], componentId: string): KitRow[] {
  return kit.map((row) => (row.componentId === componentId ? { ...row, manual: false, picks: {} } : row));
}

const wholeNumber = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : 0);

/**
 * The form state as the Server Action input. Money and weight go as typed text (the domain parses them,
 * so the messages come from one place). `forPreview` only fills what a half-typed form lacks; saving never
 * invents a value, so a missing source or amount is refused by name (AC-09).
 */
export function toOrderInput(state: OrderFormState, options: { forPreview?: boolean } = {}): OrderInput & { customerName: string | null } {
  const preview = options.forPreview === true;
  const blank = (text: string) => text.trim() === "";
  return {
    sourceId: preview && blank(state.sourceId) ? "preview" : state.sourceId,
    customerName: state.customerName.trim() || null,
    trackingNumber: state.trackingNumber.trim() || null,
    items: state.kit.map((row) => {
      const quantity = wholeNumber(row.quantity);
      const picks = Object.entries(row.picks)
        .filter(([, q]) => q > 0)
        .map(([batchId, q]) => ({ batchId, quantity: q }));
      // Manual mode with nothing chosen still sends the empty list: it must not turn into FIFO.
      return row.manual ? { componentId: row.componentId, quantity, picks } : { componentId: row.componentId, quantity };
    }),
    printWeight: preview && blank(state.printWeight) ? "0" : state.printWeight,
    saleAmount: preview && blank(state.saleAmount) ? "0" : state.saleAmount,
    taxExempt: state.taxExempt,
  };
}

/**
 * The fields of an edit. After shipping (or for an imported order) the kit and the weight are not part of the
 * patch at all, so they cannot be changed by a crafted request from this form either (AC-22).
 */
export function toOrderPatch(state: OrderFormState, options: { limited: boolean }): OrderPatch {
  const input = toOrderInput(state);
  const fields: OrderPatch = {
    sourceId: input.sourceId,
    customerName: input.customerName,
    trackingNumber: input.trackingNumber,
    saleAmount: input.saleAmount,
    taxExempt: input.taxExempt,
  };
  return options.limited ? fields : { ...fields, items: input.items, printWeight: input.printWeight };
}

/** The form state of an existing order: money and weight as the text of their fields. */
export function orderToFormState(order: {
  items: readonly { componentId: string; quantity: number }[];
  printWeightDg: number;
  saleAmountKop: number;
  sourceId: string;
  customerName: string | null;
  trackingNumber: string | null;
  taxExempt: boolean;
}): OrderFormState {
  return {
    presetId: "",
    kit: kitFromPreset(order.items),
    printWeight: `${Math.trunc(order.printWeightDg / 10)},${order.printWeightDg % 10}`,
    saleAmount: kopToInput(order.saleAmountKop),
    sourceId: order.sourceId,
    customerName: order.customerName ?? "",
    trackingNumber: order.trackingNumber ?? "",
    taxExempt: order.taxExempt,
  };
}

/**
 * What the calculation card keeps from a preview answer: the numbers of a good one, or only the message of one with
 * an error (a half-typed amount, a bad weight), so a figure of an older input never stays and a zero is not shown as a result (AC-75).
 */
export function readPreviewReply<T>(reply: { preview: T } | { error: { message: string } }): { calc: T | null; failure: string | null } {
  return "preview" in reply ? { calc: reply.preview, failure: null } : { calc: null, failure: reply.error.message };
}
