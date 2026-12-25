import type { Db } from "../../../shared/db/client";
import { runInTransaction, type UnitOfWork, uowDb } from "../../../shared/db/unit-of-work";
import { AppError, validationError } from "../../../shared/errors";
import { uuidv7 } from "../../../shared/ids";
import {
  type AllocationLine,
  type AllocationPick,
  createCatalogService,
  createInventoryService,
} from "../../inventory/app";
import { createPayoutsService } from "../../payouts/app";
import { assertCanChangeMoney, assertCanEditComposition, assertCanEditFields, nextOrderNumber, type OrderState } from "../domain/lifecycle";
import { computeOrderMoney, computeProfit, type OrderMoney, printCostKop as printCostOf } from "../domain/money";
import { parseKopecks, parseWeightDg } from "../domain/parse";
import {
  deleteOrderItemRows,
  findOrderRow,
  insertOrderItemRows,
  insertOrderRow,
  maxOrderNumber,
  orderItemRows,
  updateOrderRow,
} from "../infra/orders-repo";
import { getSettingsRow } from "../infra/settings-repo";
import { findSourceRow } from "../infra/sources-repo";
import { type ImportOrderRow, importOrderRows } from "./import-orders";
import { createOrdersReadService, type OrderDetails } from "./read";

export type OrderItemInput = { componentId: string; quantity: number; picks?: AllocationPick[] };
export type OrderInput = {
  sourceId?: string;
  customerName?: string | null;
  trackingNumber?: string | null;
  items: OrderItemInput[];
  printWeight: string | number;
  saleAmount: string | number;
  taxExempt?: boolean;
};

export type OrderPatch = {
  items?: OrderItemInput[];
  printWeight?: string | number;
  saleAmount?: string | number;
  trackingNumber?: string | null;
  customerName?: string | null;
  sourceId?: string;
  taxExempt?: boolean;
};

export type PreviewItem = {
  componentId: string;
  lines: AllocationLine[];
  costKop: number;
  missing: number;
  topUp: AllocationLine[];
  error?: { code: string; message: string };
};
/** `incomplete`: some item has a shortage or an error, so the cost, profit and payout would be wrong and are not to be shown. */
export type OrderPreview = OrderMoney & { items: PreviewItem[]; allocationsCostKop: number; incomplete: boolean };

type Parsed = { saleAmountKop: number; printWeightDg: number; taxExempt: boolean; items: OrderItemInput[] };

const clean = (value: string | null | undefined) => {
  const text = value?.trim();
  return text ? text : null;
};

function checkItems(items: readonly OrderItemInput[] | undefined): void {
  if (!items || items.length === 0) throw validationError("items", "Додайте до замовлення склад комплекту");
  const seen = new Set<string>();
  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw validationError("quantity", "Кількість має бути цілим числом більше нуля");
    }
    if (seen.has(item.componentId)) throw validationError("items", "Кожен компонент може бути в замовленні лише один раз");
    seen.add(item.componentId);
  }
}

const sameKit = (a: readonly { componentId: string; quantity: number }[], b: readonly { componentId: string; quantity: number }[]) =>
  a.length === b.length && a.every((x) => b.some((y) => y.componentId === x.componentId && y.quantity === x.quantity));

/** The parts of validation that need no database. */
function parseInput(input: OrderInput): Parsed {
  if (!input.sourceId) throw validationError("source", "Оберіть джерело замовлення");
  const saleAmountKop = parseKopecks(input.saleAmount ?? "", "sale_amount");
  checkItems(input.items);
  const printWeightDg = parseWeightDg(input.printWeight ?? "");
  return { saleAmountKop, printWeightDg, taxExempt: input.taxExempt === true, items: [...input.items] };
}

export type OrdersWriteDeps = { db: Db; now?: () => Date };

export function createOrdersWriteService({ db, now = () => new Date() }: OrdersWriteDeps) {
  const inventory = createInventoryService({ db, now });
  const catalog = createCatalogService({ db, now });
  const payouts = createPayoutsService({ db, now });
  const reader = createOrdersReadService({ db });

  /** The checks that need the database; run inside the transaction. */
  function checkReferences(tx: Db, sourceId: string, items: readonly OrderItemInput[], unchanged?: { sourceId: string; componentIds: ReadonlySet<string> }): void {
    const source = findSourceRow(tx, sourceId);
    if (!source || (source.archivedAt && sourceId !== unchanged?.sourceId)) throw validationError("source", "Оберіть джерело замовлення");
    const active = new Set(catalog.listComponents().map((c) => c.id));
    for (const item of items) {
      if (!active.has(item.componentId) && !unchanged?.componentIds.has(item.componentId)) {
        throw validationError("component", "Оберіть компонент зі складу");
      }
    }
  }

  return {
    /** One-time import: orders as transferred, inside the caller's transaction. Returns ids by order number. */
    importOrders(uow: UnitOfWork, rows: readonly ImportOrderRow[]) {
      return importOrderRows(uow, rows, now().toISOString());
    },

    /**
     * Live calculation for the form. Writes nothing; a shortage is reported per item instead of thrown.
     * `editingOrderId` previews an edit: the order's own pieces count as back on the shelf, as saving would do (AC-68).
     */
    previewOrder(input: OrderInput, options: { editingOrderId?: string } = {}): OrderPreview {
      const parsed = parseInput(input);
      // An edit is priced with the order's own snapshots, exactly as updateOrder will do (ADR-0005, AC-67).
      const editing = options.editingOrderId ? findOrderRow(db, options.editingOrderId) : undefined;
      if (options.editingOrderId && !editing) throw new AppError("order.not_found", "Замовлення не знайдено");
      const settings = editing ?? getSettingsRow(db);
      // An edit that keeps the kit and chooses nothing by hand keeps the order's own batches, as saving does.
      const keptKit =
        options.editingOrderId !== undefined &&
        sameKit(parsed.items, orderItemRows(db, options.editingOrderId)) &&
        parsed.items.every((i) => i.picks === undefined);
      const own = keptKit ? reader.getOrder(options.editingOrderId as string).allocations.filter((a) => !a.released) : [];
      const items: PreviewItem[] = parsed.items.map((item) => {
        if (keptKit) {
          const lines = own
            .filter((a) => a.componentId === item.componentId)
            .map((a) => ({ batchId: a.batchId, quantity: a.quantity, unitPriceKop: a.unitPriceKop }));
          return { componentId: item.componentId, lines, costKop: lines.reduce((sum, l) => sum + l.quantity * l.unitPriceKop, 0), missing: 0, topUp: [] };
        }
        try {
          const plan = inventory.suggestAllocation(item.componentId, item.quantity, item.picks, { ignoreOrderId: options.editingOrderId });
          return { componentId: item.componentId, lines: plan.lines, costKop: plan.costKop, missing: plan.missing, topUp: plan.topUp };
        } catch (error) {
          if (!(error instanceof AppError)) throw error;
          return { componentId: item.componentId, lines: [], costKop: 0, missing: 0, topUp: [], error: { code: error.code, message: error.message } };
        }
      });
      const allocationsCostKop = items.reduce((sum, i) => sum + i.costKop, 0);
      const money = computeOrderMoney({
        saleAmountKop: parsed.saleAmountKop,
        taxCoeffHundredths: settings.taxCoeffHundredths,
        taxExempt: parsed.taxExempt,
        allocationsCostKop,
        printWeightDg: parsed.printWeightDg,
        pricePerGramKop: settings.pricePerGramKop,
      });
      return { ...money, items, allocationsCostKop, incomplete: items.some((i) => i.error !== undefined || i.missing > 0) };
    },

    /**
     * Live calculation for an order that is already shipped (or imported): only the sale amount and the tax flag
     * can change, so the stored cost stays and profit and payout follow the order's own coefficient (AC-67).
     * An imported order keeps the profit and payout it was transferred with; asking to change what is locked
     * is refused exactly as saving would refuse it (AC-40, AC-51, ADR-0005).
     */
    previewFieldsEdit(orderId: string, input: { saleAmount: string | number; taxExempt: boolean }): OrderMoney {
      const row = findOrderRow(db, orderId);
      if (!row) throw new AppError("order.not_found", "Замовлення не знайдено");
      const saleAmountKop = parseKopecks(input.saleAmount ?? "", "sale_amount");
      const taxExempt = input.taxExempt === true;
      if (row.origin === "imported") {
        if (saleAmountKop !== row.saleAmountKop || taxExempt !== (row.taxExempt === 1)) {
          assertCanChangeMoney({
            origin: "imported",
            paymentStatus: row.paymentStatus as OrderState["paymentStatus"],
            deliveryStatus: row.deliveryStatus as OrderState["deliveryStatus"],
            cancelledAt: row.cancelledAt,
          });
        }
        return { printCostKop: row.printCostKop, costKop: row.costKop, netProfitKop: row.netProfitKop, payoutKop: row.payoutKop, payoutBelowThreshold: false };
      }
      const profit = computeProfit({ saleAmountKop, taxCoeffHundredths: row.taxCoeffHundredths, taxExempt, costKop: row.costKop });
      return { printCostKop: row.printCostKop, costKop: row.costKop, ...profit };
    },

    /**
     * One `BEGIN IMMEDIATE` transaction: plan stock, price the order from the current settings, write the
     * order with its kit copy, take the stock, create the payout. Any error undoes all of it (ADR-0008).
     * The order row goes in before the allocations because `allocations.order_id` is a foreign key.
     */
    createOrder(input: OrderInput): { orderId: string; orderNumber: number } {
      const parsed = parseInput(input);
      const sourceId = input.sourceId as string;
      return runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        checkReferences(tx, sourceId, parsed.items);

        let allocationsCostKop = 0;
        for (const item of parsed.items) {
          const plan = inventory.suggestAllocation(item.componentId, item.quantity, item.picks);
          if (plan.missing > 0) {
            throw new AppError(
              "stock.insufficient",
              `Обраних партій не вистачає: бракує ${plan.missing} шт. Додайте їх з іншої партії із залишком`,
            );
          }
          allocationsCostKop += plan.costKop;
        }

        const settings = getSettingsRow(tx);
        const money = computeOrderMoney({
          saleAmountKop: parsed.saleAmountKop,
          taxCoeffHundredths: settings.taxCoeffHundredths,
          taxExempt: parsed.taxExempt,
          allocationsCostKop,
          printWeightDg: parsed.printWeightDg,
          pricePerGramKop: settings.pricePerGramKop,
        });

        const orderId = uuidv7();
        const orderNumber = nextOrderNumber(maxOrderNumber(tx));
        const stamp = now().toISOString();
        insertOrderRow(tx, {
          id: orderId,
          orderNumber,
          origin: "system",
          title: null,
          sourceId,
          customerName: clean(input.customerName),
          trackingNumber: clean(input.trackingNumber),
          paymentStatus: "unpaid",
          deliveryStatus: "not_shipped",
          cancelledAt: null,
          lossKop: null,
          saleAmountKop: parsed.saleAmountKop,
          taxExempt: parsed.taxExempt ? 1 : 0,
          taxCoeffHundredths: settings.taxCoeffHundredths,
          pricePerGramKop: settings.pricePerGramKop,
          printWeightDg: parsed.printWeightDg,
          printCostKop: money.printCostKop,
          costKop: money.costKop,
          netProfitKop: money.netProfitKop,
          payoutKop: money.payoutKop,
          createdAt: stamp,
          updatedAt: stamp,
        });
        // The kit is a copy: later changes to a preset never reach the order (AC-16).
        insertOrderItemRows(tx, orderId, parsed.items.map((i) => ({ id: uuidv7(), componentId: i.componentId, quantity: i.quantity })));

        const placed = inventory.allocate(uow, orderId, parsed.items);
        if (placed.costKop !== allocationsCostKop) {
          throw new AppError("order.cost_mismatch", "Розподіл складу змінився під час створення замовлення; повторіть спробу");
        }
        payouts.createPayout(uow, { orderId, payoutKop: money.payoutKop, paid: false, cancelled: false });
        return { orderId, orderNumber };
      });
    },

    /**
     * Before shipping everything may change (kit, weight, fields); after shipping only sale amount, tracking
     * number, customer, source and the tax-exempt flag. A new kit is allocated FIFO from scratch after the
     * old allocations are released, and a manual batch choice does not survive (AC-68). The payout `due`
     * follows the new profit, `given` is never touched (AC-57). Money uses the order's own snapshots.
     */
    updateOrder(orderId: string, patch: OrderPatch): OrderDetails {
      const saleAmountKop = patch.saleAmount !== undefined ? parseKopecks(patch.saleAmount, "sale_amount") : undefined;
      const newWeightDg = patch.printWeight !== undefined ? parseWeightDg(patch.printWeight) : undefined;
      if (patch.items !== undefined) checkItems(patch.items);

      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const row = findOrderRow(tx, orderId);
        if (!row) throw new AppError("order.not_found", "Замовлення не знайдено");
        const state: OrderState = {
          origin: row.origin as OrderState["origin"],
          paymentStatus: row.paymentStatus as OrderState["paymentStatus"],
          deliveryStatus: row.deliveryStatus as OrderState["deliveryStatus"],
          cancelledAt: row.cancelledAt,
        };
        assertCanEditFields(state);

        const taxExemptChanged = patch.taxExempt !== undefined && patch.taxExempt !== (row.taxExempt === 1);
        const saleChanged = saleAmountKop !== undefined && saleAmountKop !== row.saleAmountKop;
        if (saleChanged || taxExemptChanged) assertCanChangeMoney(state);

        const itemsChanged =
          patch.items !== undefined &&
          (patch.items.some((i) => i.picks !== undefined) || !sameKit(patch.items, orderItemRows(tx, orderId)));
        const weightChanged = newWeightDg !== undefined && newWeightDg !== row.printWeightDg;
        if (itemsChanged || weightChanged) assertCanEditComposition(state);

        // A reference that is not changed stays valid even if it was archived afterwards (AC-64).
        if (patch.sourceId !== undefined && patch.sourceId !== row.sourceId) {
          const source = findSourceRow(tx, patch.sourceId);
          if (!source || source.archivedAt) throw validationError("source", "Оберіть джерело замовлення");
        }

        let costKop = row.costKop;
        let printCostKop = row.printCostKop;
        let allocationsCostKop = row.costKop - row.printCostKop;
        if (itemsChanged) {
          const items = patch.items as OrderItemInput[];
          const keptComponents = new Set(orderItemRows(tx, orderId).map((i) => i.componentId));
          checkReferences(tx, patch.sourceId ?? row.sourceId, items, { sourceId: row.sourceId, componentIds: keptComponents });
          inventory.releaseAllocations(uow, orderId);
          allocationsCostKop = inventory.allocate(uow, orderId, items).costKop;
          deleteOrderItemRows(tx, orderId);
          insertOrderItemRows(tx, orderId, items.map((i) => ({ id: uuidv7(), componentId: i.componentId, quantity: i.quantity })));
        }
        if (weightChanged) printCostKop = printCostOf(newWeightDg as number, row.pricePerGramKop);
        if (itemsChanged || weightChanged) costKop = allocationsCostKop + printCostKop;

        const taxExempt = patch.taxExempt ?? row.taxExempt === 1;
        // An imported order keeps its transferred money: nothing above can change it, so nothing is recalculated.
        const imported = state.origin === "imported";
        const profit = imported
          ? { netProfitKop: row.netProfitKop, payoutKop: row.payoutKop }
          : computeProfit({
              saleAmountKop: saleAmountKop ?? row.saleAmountKop,
              taxCoeffHundredths: row.taxCoeffHundredths,
              taxExempt,
              costKop,
            });
        updateOrderRow(tx, orderId, {
          ...(patch.sourceId !== undefined && { sourceId: patch.sourceId }),
          ...(patch.customerName !== undefined && { customerName: clean(patch.customerName) }),
          ...(patch.trackingNumber !== undefined && { trackingNumber: clean(patch.trackingNumber) }),
          ...(weightChanged && { printWeightDg: newWeightDg }),
          saleAmountKop: saleAmountKop ?? row.saleAmountKop,
          taxExempt: taxExempt ? 1 : 0,
          printCostKop,
          costKop,
          netProfitKop: profit.netProfitKop,
          payoutKop: profit.payoutKop,
          updatedAt: now().toISOString(),
        });
        if (!imported) {
          payouts.syncDue(uow, { orderId, payoutKop: profit.payoutKop, paid: state.paymentStatus === "paid", cancelled: false });
        }
      });
      return reader.getOrder(orderId);
    },
  };
}

export type OrdersWriteService = ReturnType<typeof createOrdersWriteService>;
