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
import { confirmUnpayAction } from "./actions";
import { LossForm, StatusActions } from "./status-actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ confirm?: string; error?: string }> };

export default async function OrderPage({ params, searchParams }: Props) {
  await requireSession();
  const { id } = await params;
  const { confirm, error } = await searchParams;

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
      <OrderCardView
        order={{
          orderNumber: order.orderNumber,
          origin: order.origin,
          cancelled: order.cancelled,
          customerName: order.customerName,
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
    </div>
  );
}
