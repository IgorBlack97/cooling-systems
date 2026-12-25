import type { BatchCategory, BatchSourceRow, OrderSourceRow, SourceRow } from "../domain/map-rows";
import type { Cell, Sheet, Workbook } from "./xlsx-reader";

export type BatchBlock = {
  category: BatchCategory;
  name: string;
  store: string;
  quantity: string;
  unitPrice: string;
  remaining: string;
  /** Optional purchase date column; the real sheet has none. */
  date?: string;
  /** Columns whose fill colour tells the state of the row, in order; the first coloured cell wins. */
  color: string[];
};

export type Layout = {
  sheet: string;
  firstRow: number;
  batchBlocks: BatchBlock[];
  orders: {
    number: string;
    title: string;
    source: string;
    cost: string;
    sale: string;
    customer?: string;
    tracking?: string;
  };
  /** Stored tax coefficient column in whole hundredths (93); when absent `defaultTaxCoeffHundredths` is used. */
  taxCoeffColumn?: string;
  /** Stored payout column in UAH; when absent the payout is derived from the profit by the orders rule (review R4). */
  payoutColumn?: string;
  defaultTaxCoeffHundredths: number;
};

/** Columns of `Deye fan frame.xlsx` as documented in docs/features/cooling-systems/import-mapping.md. */
export const DEFAULT_LAYOUT: Layout = {
  sheet: "Замовлення",
  firstRow: 7,
  batchBlocks: [
    { category: "cooler", name: "D", store: "E", quantity: "F", unitPrice: "G", remaining: "I", color: ["C", "D"] },
    { category: "controller", name: "P", store: "Q", quantity: "R", unitPrice: "S", remaining: "U", color: ["O", "P"] },
    { category: "psu", name: "AB", store: "AC", quantity: "AD", unitPrice: "AE", remaining: "AG", color: ["AA", "AB"] },
    { category: "extra", name: "AN", store: "AO", quantity: "AP", unitPrice: "AQ", remaining: "AS", color: ["AM", "AN"] },
  ],
  orders: { number: "AY", title: "AZ", source: "BA", cost: "BH", sale: "BI", customer: "BL", tracking: "BO" },
  defaultTaxCoeffHundredths: 93,
};

const NOT_A_NUMBER = Number.NaN;

/** "85", "95.5", "2000.1" → integer kopecks without float arithmetic; anything else is NaN (the row goes pending). */
export function kopecks(text: string | null | undefined): number {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec((text ?? "").trim());
  if (!m) return NOT_A_NUMBER;
  const fraction = (m[3] ?? "").padEnd(3, "0");
  let value = Number(m[2]) * 100 + Number(fraction.slice(0, 2));
  if (Number(fraction[2]) >= 5) value += 1; // half up on the third digit also absorbs binary noise such as 2.9999999999999996
  return m[1] ? -value : value;
}

/** Whole numbers only (quantities, order numbers, hundredths); Excel writes them as "3.0". A real fraction or an empty cell is NaN. */
export function integer(text: string | null | undefined): number {
  const m = /^(-?\d+)(?:\.0+)?$/.exec((text ?? "").trim());
  return m ? Number(m[1]) : NOT_A_NUMBER;
}

const clean = (cell: Cell | undefined) => {
  const v = cell?.value?.trim();
  return v ? v : null;
};

function firstFill(sheet: Sheet, columns: string[], row: number): string | null {
  for (const column of columns) {
    const fill = sheet.cell(column, row)?.fill;
    if (fill) return fill;
  }
  return null;
}

/**
 * `whole.fraction` in hundredths when the fraction is a two-digit value followed by a long run of float noise
 * (nine zeros or nine nines or more), else null. Pure string work, no float arithmetic.
 */
function noiseHundredths(whole: number, fraction: string): number | null {
  if (fraction.length < 12) return null;
  const head = Number(fraction.slice(0, 2));
  const tail = fraction.slice(2);
  if (/^0{9,}\d*$/.test(tail)) return whole * 100 + head;
  if (/^9{9,}\d*$/.test(tail)) return whole * 100 + head + 1;
  return null;
}

/**
 * A tax coefficient as the sheet may write it: whole hundredths (91, 93.0) or a fraction (0.91, 0,93, 1).
 * Anything else (including a third decimal) is NaN, so the row goes pending.
 */
export function hundredths(text: string | null | undefined): number {
  const m = /^(\d+)(?:[.,](\d+))?$/.exec((text ?? "").trim());
  if (!m) return NOT_A_NUMBER;
  const whole = Number(m[1]);
  const fraction = m[2] ?? "";
  // Binary noise of a long decimal (0.93000000000000005, 0.9299999999999999) is absorbed; a real third decimal (0.925) is not.
  const noisy = noiseHundredths(whole, fraction);
  if (noisy !== null) {
    if (whole >= 2) return noisy % 100 === 0 ? noisy / 100 : NOT_A_NUMBER;
    return noisy >= 1 && noisy <= 100 ? noisy : NOT_A_NUMBER;
  }
  if (whole >= 2) return /^0*$/.test(fraction) ? whole : NOT_A_NUMBER;
  if (fraction.length > 2) return NOT_A_NUMBER;
  return whole * 100 + Number(fraction.padEnd(2, "0"));
}

/** Turns the sheet into rows for `mapRows`. A row with any content is returned, never silently skipped. */
export function extractRows(workbook: Workbook, layout: Layout = DEFAULT_LAYOUT): SourceRow[] {
  const sheet = workbook.sheet(layout.sheet);
  if (!sheet) throw new Error(`Sheet "${layout.sheet}" not found`);
  const rows: SourceRow[] = [];

  for (let n = layout.firstRow; n <= sheet.lastRow; n++) {
    for (const block of layout.batchBlocks) {
      const name = clean(sheet.cell(block.name, n));
      const quantityText = clean(sheet.cell(block.quantity, n));
      // A row with values but no name is returned too (it waits for the owner), only a really empty one is skipped.
      const filled = [block.store, block.unitPrice, block.remaining].some((column) => clean(sheet.cell(column, n)) !== null) || quantityText !== null;
      if (!name && !filled) continue;
      const batch: BatchSourceRow = {
        kind: "batch",
        rowNo: n,
        category: block.category,
        name: name ?? "",
        store: clean(sheet.cell(block.store, n)),
        purchaseDate: block.date ? clean(sheet.cell(block.date, n)) : null,
        quantity: quantityText === null ? null : integer(quantityText),
        remaining: integer(clean(sheet.cell(block.remaining, n))),
        unitPriceKop: kopecks(clean(sheet.cell(block.unitPrice, n))),
        color: firstFill(sheet, block.color, n),
      };
      rows.push(batch);
    }

    const o = layout.orders;
    const numberText = clean(sheet.cell(o.number, n));
    const title = clean(sheet.cell(o.title, n));
    const others = [o.source, o.sale, o.cost, o.customer, o.tracking].some((column) => column && clean(sheet.cell(column, n)) !== null);
    if (numberText === null && title === null && !others) continue;
    const order: OrderSourceRow = {
      kind: "order",
      rowNo: n,
      orderNumber: integer(numberText),
      title: title ?? "",
      sourceName: clean(sheet.cell(o.source, n)) ?? "",
      customerName: o.customer ? clean(sheet.cell(o.customer, n)) : null,
      trackingNumber: o.tracking ? clean(sheet.cell(o.tracking, n)) : null,
      saleKop: kopecks(clean(sheet.cell(o.sale, n))),
      costKop: kopecks(clean(sheet.cell(o.cost, n))),
      taxCoeffHundredths: layout.taxCoeffColumn ? hundredths(clean(sheet.cell(layout.taxCoeffColumn, n))) : layout.defaultTaxCoeffHundredths,
      // The `Націнка` column (BJ) is not read: the profit is priced by the order rule, as the owner decided (review R4).
      netProfitKop: null,
      payoutKop: layout.payoutColumn ? kopecks(clean(sheet.cell(layout.payoutColumn, n))) : null,
      color: firstFill(sheet, [o.number, o.title], n),
    };
    rows.push(order);
  }
  return rows;
}
