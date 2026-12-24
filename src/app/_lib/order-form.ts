import type { OrderInput } from "../../modules/orders/app";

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
      const picks = row.manual
        ? Object.entries(row.picks)
            .filter(([, q]) => q > 0)
            .map(([batchId, q]) => ({ batchId, quantity: q }))
        : [];
      return picks.length > 0 ? { componentId: row.componentId, quantity, picks } : { componentId: row.componentId, quantity };
    }),
    printWeight: preview && blank(state.printWeight) ? "0" : state.printWeight,
    saleAmount: preview && blank(state.saleAmount) ? "0" : state.saleAmount,
    taxExempt: state.taxExempt,
  };
}
