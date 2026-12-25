/**
 * Pure mapping of already extracted spreadsheet rows to what the one-time import writes (AC-39..41).
 * No Excel library, no database, no recalculation: stored values are carried over as they are (ADR-0005).
 * A row whose state cannot be matched unambiguously is returned in `pending`, never guessed, never dropped.
 */

export type PaymentStatus = "unpaid" | "paid";
export type DeliveryStatus = "not_shipped" | "shipped" | "received";
export type BatchCategory = "cooler" | "controller" | "psu" | "extra";

/** The state a colour (or an owner's decision) stands for. */
export type RowState = { payment: PaymentStatus; delivery: DeliveryStatus; payoutGiven: boolean };
/** ARGB colour → state. The key `none` stands for a row without any colour. */
export type ColorRules = Record<string, RowState>;

export type OrderSourceRow = {
  kind: "order";
  rowNo: number;
  orderNumber: number;
  title: string;
  sourceName: string;
  customerName: string | null;
  trackingNumber: string | null;
  saleKop: number;
  costKop: number;
  taxCoeffHundredths: number;
  netProfitKop: number;
  payoutKop: number;
  color: string | null;
};

export type BatchSourceRow = {
  kind: "batch";
  rowNo: number;
  category: BatchCategory;
  name: string;
  store: string | null;
  purchaseDate: string | null;
  quantity: number | null;
  remaining: number;
  unitPriceKop: number;
  color: string | null;
};

export type SourceRow = OrderSourceRow | BatchSourceRow;

export type PendingReason = "unknown_color" | "ambiguous_state" | "invalid_value" | "duplicate_number";
export type PendingRow = {
  rowNo: number;
  orderNumber: number | null;
  color: string | null;
  reason: PendingReason;
  detail: string;
};

export type MappedOrder = {
  rowNo: number;
  orderNumber: number;
  title: string;
  sourceName: string;
  customerName: string | null;
  trackingNumber: string | null;
  paymentStatus: PaymentStatus;
  deliveryStatus: DeliveryStatus;
  saleKop: number;
  costKop: number;
  taxCoeffHundredths: number;
  netProfitKop: number;
  payoutKop: number;
};
export type MappedPayout = { orderNumber: number; dueKop: number; givenKop: number; isGiven: boolean };
export type MappedBatch = {
  rowNo: number;
  /** Position among all batch rows of the sheet, used when the date is missing (oldest first). */
  position: number;
  category: BatchCategory;
  name: string;
  store: string | null;
  purchaseDate: string | null;
  initialQuantity: number;
  remaining: number;
  consumedBeforeImport: number;
  unitPriceKop: number;
  initialQuantityAssumed: boolean;
};
/** Rows the owner chose to leave out; they are counted in the report, never dropped silently. */
export type SkippedRow = { rowNo: number; kind: "order" | "batch" };
export type MappedImport = {
  batches: MappedBatch[];
  orders: MappedOrder[];
  payouts: MappedPayout[];
  pending: PendingRow[];
  skipped: SkippedRow[];
};

/** Values of an order row that the owner supplies or corrects with his decision. */
export type OrderValues = Partial<
  Pick<OrderSourceRow, "sourceName" | "customerName" | "trackingNumber" | "saleKop" | "costKop" | "taxCoeffHundredths" | "netProfitKop" | "payoutKop">
>;
/** The owner's decision for one order row: leave it out, or give its state (and, if needed, the missing values). */
export type RowDecision = { skip: true } | (RowState & { values?: OrderValues });
/** The owner's decision for one batch row: leave it out, or take it as written whatever its colour says. */
export type BatchDecision = { skip: true } | { accept: true };

export type MapOptions = {
  /** Colours of order rows; empty by default: the sheet does not document them, so nothing is guessed. */
  colorRules?: ColorRules;
  /** The owner's decision per sheet row number, for order rows that were pending. */
  decisions?: Record<number, RowDecision>;
  /** The owner's decision per batch row, keyed `<row number>:<block>` (a row holds one batch per block). */
  batchDecisions?: Record<string, BatchDecision>;
};

/** Colours of component rows (spec §8 default): green = used up, yellow = something left. */
export const BATCH_COLOR_USED_UP = "FF00FF00";
export const BATCH_COLOR_IN_STOCK = "FFFFFF00";

const isInt = (n: number) => Number.isSafeInteger(n);

function invalidOrderValue(row: OrderSourceRow): string | null {
  if (!isInt(row.orderNumber) || row.orderNumber <= 0) return "order number must be a positive integer";
  if (row.sourceName.trim() === "") return "order source is empty";
  if (!isInt(row.saleKop) || row.saleKop < 0) return "sale amount must be a non-negative integer of kopecks";
  if (!isInt(row.costKop) || row.costKop < 0) return "cost must be a non-negative integer of kopecks";
  if (!isInt(row.taxCoeffHundredths) || row.taxCoeffHundredths < 1 || row.taxCoeffHundredths > 100) return "tax coefficient must be 1..100 hundredths";
  if (!isInt(row.netProfitKop)) return "net profit must be an integer of kopecks";
  if (!isInt(row.payoutKop) || row.payoutKop < 0) return "payout must be a non-negative integer of kopecks";
  return null;
}

function toPayout(orderNumber: number, payoutKop: number, state: RowState): MappedPayout {
  if (state.payment === "unpaid") return { orderNumber, dueKop: 0, givenKop: 0, isGiven: false };
  return state.payoutGiven
    ? { orderNumber, dueKop: payoutKop, givenKop: payoutKop, isGiven: true }
    : { orderNumber, dueKop: payoutKop, givenKop: 0, isGiven: false };
}

export function mapRows(rows: readonly SourceRow[], options: MapOptions = {}): MappedImport {
  const rules = options.colorRules ?? {};
  const decisions = options.decisions ?? {};
  const batchDecisions = options.batchDecisions ?? {};
  const result: MappedImport = { batches: [], orders: [], payouts: [], pending: [], skipped: [] };
  const seenNumbers = new Set<number>();
  let position = 0;

  for (const row of rows) {
    if (row.kind === "order") {
      const pend = (reason: PendingReason, detail: string) =>
        result.pending.push({ rowNo: row.rowNo, orderNumber: row.orderNumber, color: row.color, reason, detail });

      const decision = decisions[row.rowNo];
      if (decision && "skip" in decision) {
        result.skipped.push({ rowNo: row.rowNo, kind: "order" });
        continue;
      }
      const { values, ...decidedState } = decision ?? {};
      const filled: OrderSourceRow = { ...row, ...values };
      const invalid = invalidOrderValue(filled);
      if (invalid) {
        pend("invalid_value", invalid);
        continue;
      }
      if (seenNumbers.has(filled.orderNumber)) {
        pend("duplicate_number", `order number ${row.orderNumber} already appears in an earlier row`);
        continue;
      }
      const state: RowState | undefined = decision ? (decidedState as RowState) : rules[row.color ?? "none"];
      if (!state) {
        pend("unknown_color", `no rule for ${row.color ?? "an uncoloured row"}: the owner must decide`);
        continue;
      }
      seenNumbers.add(filled.orderNumber);
      result.orders.push({
        rowNo: filled.rowNo,
        orderNumber: filled.orderNumber,
        title: filled.title,
        sourceName: filled.sourceName,
        customerName: filled.customerName,
        trackingNumber: filled.trackingNumber,
        paymentStatus: state.payment,
        deliveryStatus: state.delivery,
        saleKop: filled.saleKop,
        costKop: filled.costKop,
        taxCoeffHundredths: filled.taxCoeffHundredths,
        netProfitKop: filled.netProfitKop,
        payoutKop: filled.payoutKop,
      });
      result.payouts.push(toPayout(filled.orderNumber, filled.payoutKop, state));
      continue;
    }

    const at = position++;
    const pend = (reason: PendingReason, detail: string) =>
      result.pending.push({ rowNo: row.rowNo, orderNumber: null, color: row.color, reason, detail });
    const decision = batchDecisions[`${row.rowNo}:${row.category}`];
    if (decision && "skip" in decision) {
      result.skipped.push({ rowNo: row.rowNo, kind: "batch" });
      continue;
    }
    if (row.name.trim() === "") {
      pend("invalid_value", "the row has values but no name: name it, or skip it");
      continue;
    }
    const initial = row.quantity ?? row.remaining;
    if (!isInt(row.remaining) || row.remaining < 0 || !isInt(initial) || initial <= 0 || row.remaining > initial || !isInt(row.unitPriceKop) || row.unitPriceKop < 0) {
      pend("invalid_value", "quantity, remainder and price must be integers with 0 <= remainder <= quantity");
      continue;
    }
    const accepted = decision !== undefined && "accept" in decision;
    if (!accepted && row.color !== null && row.color !== BATCH_COLOR_USED_UP && row.color !== BATCH_COLOR_IN_STOCK) {
      pend("unknown_color", `colour ${row.color} is neither used up nor in stock`);
      continue;
    }
    if (!accepted && ((row.color === BATCH_COLOR_USED_UP && row.remaining !== 0) || (row.color === BATCH_COLOR_IN_STOCK && row.remaining === 0))) {
      pend("ambiguous_state", "the colour contradicts the remainder written in the row");
      continue;
    }
    result.batches.push({
      rowNo: row.rowNo,
      position: at,
      category: row.category,
      name: row.name,
      store: row.store,
      purchaseDate: row.purchaseDate,
      initialQuantity: initial,
      remaining: row.remaining,
      consumedBeforeImport: initial - row.remaining,
      unitPriceKop: row.unitPriceKop,
      initialQuantityAssumed: row.quantity === null,
    });
  }
  return result;
}
