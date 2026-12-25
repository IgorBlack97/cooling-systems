import type { Db } from "../../../shared/db/client";
import { runInTransaction } from "../../../shared/db/unit-of-work";
import { AppError } from "../../../shared/errors";
import { createInventoryService } from "../../inventory/app";
import { importedOrderMoney } from "../../orders/app/import-orders";
import { createOrdersReadService } from "../../orders/app/read";
import { createOrdersWriteService } from "../../orders/app/write";
import { createPayoutsService } from "../../payouts/app";
import { assertValidDecisions } from "../domain/decisions";
import { type BatchDecision, type ColorRules, mapRows, type MappedImport, type RowDecision } from "../domain/map-rows";
import { assertResolved, buildReport, type ImportReport, reconcile, type SheetTotals } from "../domain/report";
import { DEFAULT_LAYOUT, extractRows, type Layout } from "../infra/extract-rows";
import { readWorkbook } from "../infra/xlsx-reader";

export type ImportConfig = {
  /** Colour → state of order rows; empty by default, so unclear rows wait for the owner (AC-41). */
  colorRules?: ColorRules;
  /** The owner's decision per sheet row number: the state of an order row, missing values, or «skip». */
  decisions?: Record<number, RowDecision>;
  /** The owner's decision per batch row, keyed `<row number>:<block>` (cooler, controller, psu, extra). */
  batchDecisions?: Record<string, BatchDecision>;
  /** Totals of the whole sheet; the write requires them to match the report (AC-39). */
  expect?: SheetTotals;
  layout?: Partial<Layout>;
};

export type ImportResult = {
  written: boolean;
  report: ImportReport;
  reconciliation: ReturnType<typeof reconcile> | null;
  warnings: string[];
};

export type RunImportInput = { db: Db; file: string; write: boolean; config?: ImportConfig; now?: () => Date };

/**
 * The one-time transfer. A dry run (`write: false`, the default of the command) reads and maps the file and
 * returns the report without touching the database. A write needs an empty database, no pending rows and
 * a report that matches the totals of the sheet, and puts batches, orders and payouts in one transaction.
 */
export function runImport({ db, file, write, config = {}, now = () => new Date() }: RunImportInput): ImportResult {
  assertValidDecisions(config.decisions, config.batchDecisions); // a typo in a decision is refused by name before anything is read
  const layout: Layout = { ...DEFAULT_LAYOUT, ...config.layout };
  const mapped: MappedImport = mapRows(extractRows(readWorkbook(file), layout), {
    colorRules: config.colorRules,
    decisions: config.decisions,
    batchDecisions: config.batchDecisions,
    priceOrder: importedOrderMoney,
  });
  const report = buildReport(mapped);
  const reconciliation = config.expect ? reconcile(report, config.expect) : null;
  const warnings: string[] = [];
  if (!layout.payoutColumn) {
    warnings.push("Колонку виплат не задано: виплати розраховано від чистого прибутку (прибуток мінус 100 грн), а не прочитано з таблиці; звірте суму «невіддано Батькові».");
  }
  if (!layout.taxCoeffColumn) {
    warnings.push(`Колонку коефіцієнта податку не задано: усі замовлення отримають ${layout.defaultTaxCoeffHundredths / 100}, а історичні 0,9 / 0,91 буде втрачено.`);
  }
  if (report.skippedCount > 0) warnings.push(`${report.skippedCount} рядків пропущено за рішенням Власника (їх названо у звіті): відніміть їх суми від значень «expect».`);
  if (mapped.batches.some((b) => b.purchaseDate === null)) warnings.push("У таблиці немає дат закупівлі: партії впорядковано за порядком рядків.");
  if (report.assumedInitialQuantityCount > 0) warnings.push(`${report.assumedInitialQuantityCount} партій без початкової кількості: прийнято залишок.`);

  if (!write) return { written: false, report, reconciliation, warnings };

  const inventory = createInventoryService({ db, now });
  const orders = createOrdersWriteService({ db, now });
  const payouts = createPayoutsService({ db, now });
  const hasData = inventory.getStock().components.length > 0 || createOrdersReadService({ db }).listOrders({}).length > 0;
  if (hasData) throw new AppError("import.not_empty", "Перенесення виконується лише на порожній базі");
  assertResolved(mapped);
  if (!config.expect) throw new AppError("import.totals_required", "Для запису вкажіть суми всієї таблиці, з якими має збігтися звіт");
  if (!reconciliation?.matches) {
    throw new AppError("import.totals_mismatch", "Звіт не збігається із сумами таблиці: запис заблоковано, звірте значення");
  }

  runInTransaction(db, (uow) => {
    inventory.importBatches(
      uow,
      mapped.batches.map((b) => ({
        componentName: b.name.trim(),
        storeName: b.store,
        purchaseDate: b.purchaseDate,
        initialQuantity: b.initialQuantity,
        consumedBeforeImport: b.consumedBeforeImport,
        unitPriceKop: b.unitPriceKop,
      })),
    );
    const ids = orders.importOrders(
      uow,
      mapped.orders.map((o) => ({
        orderNumber: o.orderNumber,
        title: o.title.trim() === "" ? null : o.title.trim(),
        sourceName: o.sourceName.trim(),
        customerName: o.customerName,
        trackingNumber: o.trackingNumber,
        paymentStatus: o.paymentStatus,
        deliveryStatus: o.deliveryStatus,
        saleKop: o.saleKop,
        costKop: o.costKop,
        taxCoeffHundredths: o.taxCoeffHundredths,
        netProfitKop: o.netProfitKop,
        payoutKop: o.payoutKop,
      })),
    );
    payouts.importPayouts(
      uow,
      mapped.payouts.map((p) => ({ orderId: ids.get(p.orderNumber) as string, dueKop: p.dueKop, givenKop: p.givenKop, isGiven: p.isGiven })),
    );
  });
  return { written: true, report, reconciliation, warnings };
}
