import Link from "next/link";
import { notFound } from "next/navigation";
import { inventory } from "../../../../modules/inventory/app";
import { orders } from "../../../../modules/orders/app";
import { payouts } from "../../../../modules/payouts/app";
import { AppError } from "../../../../shared/errors";
import { OrderCardView } from "../../../_components/order-card-view";
import { Alert } from "../../../_components/ui/alert";
import { ConfirmPanel } from "../../../_components/ui/confirm-panel";
import { Money } from "../../../_components/ui/money";
import { kopToInput } from "../../../_lib/format";
import { requireSession } from "../../../_lib/session";
import { orderToFormState } from "../../../_lib/order-form";
import { confirmUnpayAction } from "./actions";
import { CancelPanel } from "./cancel-panel";
import { EditForm } from "./edit-form";
import { LossForm, StatusActions } from "./status-actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ confirm?: string; edit?: string; error?: string }> };

const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-canvas";

export default async function OrderPage({ params, searchParams }: Props) {
  await requireSession();
  const { id } = await params;
  const { confirm, edit, error } = await searchParams;

  let order;
  try {
    order = orders().getOrder(id);
  } catch (e) {
    if (e instanceof AppError && e.code === "order.not_found") notFound();
    throw e;
  }

  const purchaseDates = new Map(inventory().getStock().components.flatMap((c) => c.batches.map((b) => [b.id, b.purchaseDate] as const)));
  const payout = payouts()
    .getPayouts([{ orderId: id, payoutKop: order.payoutKop, paid: order.paymentStatus === "paid", cancelled: order.cancelled }])
    .rows.find((row) => row.orderId === id);
  const payoutGiven = payout?.isGiven ?? false;

  const editing = edit === "1" && !order.cancelled;
  const limited = order.origin === "imported" || order.deliveryStatus !== "not_shipped";
  const cancelling = confirm === "cancel" && !order.cancelled;

  const controls = order.cancelled ? (
    <LossForm orderId={id} lossText={order.lossKop === null ? "" : kopToInput(order.lossKop)} />
  ) : (
    <StatusActions
      orderId={id}
      payment={order.paymentStatus as "paid" | "unpaid"}
      delivery={order.deliveryStatus as "not_shipped" | "shipped" | "received"}
      trackingNumber={order.trackingNumber}
      payoutGiven={payoutGiven}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <Link href="/orders" className="text-sm text-brand-700 hover:underline">
        &lt; Замовлення
      </Link>
      {error ? <Alert variant="error">{error}</Alert> : null}
      {confirm === "unpay" && payoutGiven && !order.cancelled ? (
        <ConfirmPanel
          title="Зняти оплату?"
          confirmLabel="Так, зняти оплату"
          cancelLabel="Не знімати"
          action={confirmUnpayAction.bind(null, id)}
          cancelHref={`/orders/${id}`}
        >
          Виплату за цим замовленням уже віддано (<Money kop={payout?.givenKop ?? 0} />). Якщо зняти «оплачено», виплата перестане належати, а віддана сума
          лишиться окремим рядком у балансі Батька.
        </ConfirmPanel>
      ) : null}
      {cancelling ? <CancelPanel orderId={id} orderNumber={order.orderNumber} givenKop={payout?.givenKop ?? 0} /> : null}
      {editing ? (
        <div className="flex flex-col gap-4">
          <h1 className="text-xl font-semibold">Редагування #{order.orderNumber}</h1>
          <EditForm
            orderId={id}
            initial={orderToFormState({ ...order, taxExempt: order.taxExempt === 1 })}
            limited={limited}
            moneyLocked={order.origin === "imported"}
            components={inventory().listComponents({ includeArchived: true }).map((c) => ({ id: c.id, name: c.name }))}
            sources={orders()
              .listSources({ includeArchived: true })
              .filter((s) => !s.archivedAt || s.id === order.sourceId)
              .map((s) => ({ id: s.id, name: s.archivedAt ? `${s.name} (в архіві)` : s.name }))}
            batches={batchesForEdit(order.allocations)}
          />
        </div>
      ) : (
        <>
          <OrderCardView
            order={{
              orderNumber: order.orderNumber,
              origin: order.origin,
              cancelled: order.cancelled,
              customerName: order.customerName,
              title: order.title,
              trackingNumber: order.trackingNumber,
              sourceName: order.sourceName,
              paymentStatus: order.paymentStatus,
              deliveryStatus: order.deliveryStatus,
              saleAmountKop: order.saleAmountKop,
              printWeightDg: order.printWeightDg,
              printCostKop: order.printCostKop,
              costKop: order.costKop,
              netProfitKop: order.netProfitKop,
              payoutKop: order.payoutKop,
              lossKop: order.lossKop,
              items: order.items.map((i) => ({ name: i.name, quantity: i.quantity })),
              batches: order.allocations
                .filter((a) => !a.released)
                .map((a) => ({ componentName: a.componentName, purchaseDate: purchaseDates.get(a.batchId) ?? "", quantity: a.quantity, unitPriceKop: a.unitPriceKop })),
            }}
            controls={controls}
          />
          {!order.cancelled && !cancelling ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
              <Link href="?edit=1" className={BUTTON}>
                Редагувати
              </Link>
              <Link href="?confirm=cancel" className={BUTTON}>
                Скасувати
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Batches of every component for an edit: the order's own pieces count as back in their batches, as saving does (AC-68). */
function batchesForEdit(allocations: { batchId: string; quantity: number; released: boolean }[]) {
  const own = new Map(allocations.filter((a) => !a.released).map((a) => [a.batchId, a.quantity]));
  const stock = inventory();
  const storeNames = new Map(stock.listStores({ includeArchived: true }).map((s) => [s.id, s.name]));
  return Object.fromEntries(
    stock.getStock().components.map((c) => [
      c.componentId,
      c.batches
        .map((b) => ({
          id: b.id,
          purchaseDate: b.purchaseDate,
          storeName: (b.storeId && storeNames.get(b.storeId)) || "",
          remaining: b.remaining + (own.get(b.id) ?? 0),
          unitPriceKop: b.unitPriceKop,
        }))
        .filter((b) => b.remaining > 0),
    ]),
  );
}
