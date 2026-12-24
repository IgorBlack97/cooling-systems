import type { Db } from "../../../shared/db/client";
import { runInTransaction, uowDb } from "../../../shared/db/unit-of-work";
import { AppError, validationError } from "../../../shared/errors";
import { uuidv7 } from "../../../shared/ids";
import {
  type AllocationLine,
  type AllocationPick,
  createCatalogService,
  createInventoryService,
} from "../../inventory/app";
import { createPayoutsService } from "../../payouts/app";
import { nextOrderNumber } from "../domain/lifecycle";
import { computeOrderMoney, type OrderMoney } from "../domain/money";
import { parseKopecks, parseWeightDg } from "../domain/parse";
import { insertOrderItemRows, insertOrderRow, maxOrderNumber } from "../infra/orders-repo";
import { getSettingsRow } from "../infra/settings-repo";
import { findSourceRow } from "../infra/sources-repo";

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

export type PreviewItem = {
  componentId: string;
  lines: AllocationLine[];
  costKop: number;
  missing: number;
  topUp: AllocationLine[];
  error?: { code: string; message: string };
};
export type OrderPreview = OrderMoney & { items: PreviewItem[]; allocationsCostKop: number };

type Parsed = { saleAmountKop: number; printWeightDg: number; taxExempt: boolean; items: OrderItemInput[] };

const clean = (value: string | null | undefined) => {
  const text = value?.trim();
  return text ? text : null;
};

/** The parts of validation that need no database. */
function parseInput(input: OrderInput): Parsed {
  if (!input.sourceId) throw validationError("source", "Оберіть джерело замовлення");
  const saleAmountKop = parseKopecks(input.saleAmount ?? "", "sale_amount");
  if (!input.items || input.items.length === 0) throw validationError("items", "Додайте до замовлення склад комплекту");
  const seen = new Set<string>();
  for (const item of input.items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw validationError("quantity", "Кількість має бути цілим числом більше нуля");
    }
    if (seen.has(item.componentId)) throw validationError("items", "Кожен компонент може бути в замовленні лише один раз");
    seen.add(item.componentId);
  }
  const printWeightDg = parseWeightDg(input.printWeight ?? "");
  return { saleAmountKop, printWeightDg, taxExempt: input.taxExempt === true, items: [...input.items] };
}

export type OrdersWriteDeps = { db: Db; now?: () => Date };

export function createOrdersWriteService({ db, now = () => new Date() }: OrdersWriteDeps) {
  const inventory = createInventoryService({ db, now });
  const catalog = createCatalogService({ db, now });
  const payouts = createPayoutsService({ db, now });

  /** The checks that need the database; run inside the transaction. */
  function checkReferences(tx: Db, sourceId: string, items: readonly OrderItemInput[]): void {
    const source = findSourceRow(tx, sourceId);
    if (!source || source.archivedAt) throw validationError("source", "Оберіть джерело замовлення");
    const active = new Set(catalog.listComponents().map((c) => c.id));
    for (const item of items) {
      if (!active.has(item.componentId)) throw validationError("component", "Оберіть компонент зі складу");
    }
  }

  return {
    /** Live calculation for the form. Writes nothing; a shortage is reported per item instead of thrown. */
    previewOrder(input: OrderInput): OrderPreview {
      const parsed = parseInput(input);
      const settings = getSettingsRow(db);
      const items: PreviewItem[] = parsed.items.map((item) => {
        try {
          const plan = inventory.suggestAllocation(item.componentId, item.quantity, item.picks);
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
      return { ...money, items, allocationsCostKop };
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
  };
}

export type OrdersWriteService = ReturnType<typeof createOrdersWriteService>;
