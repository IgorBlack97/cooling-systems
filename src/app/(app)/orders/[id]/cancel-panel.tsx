import { ConfirmPanel } from "../../../_components/ui/confirm-panel";
import { Money } from "../../../_components/ui/money";
import { cancelOrderAction } from "./actions";

/** W-07b: the consequences of cancelling, on the card itself; without «Так, скасувати» nothing happens. */
export function CancelPanel({ orderId, orderNumber, givenKop = 0 }: { orderId: string; orderNumber: number; givenKop?: number }) {
  return (
    <ConfirmPanel
      title={`Скасувати замовлення #${orderNumber}?`}
      confirmLabel="Так, скасувати"
      cancelLabel="Не скасовувати"
      action={cancelOrderAction.bind(null, orderId)}
      cancelHref={`/orders/${orderId}`}
    >
      <ul className="list-disc pl-5">
        <li>компоненти повернуться в ті самі партії</li>
        <li>прибуток і виплата стануть 0</li>
        {givenKop > 0 ? (
          <li>
            віддана вже сума (<Money kop={givenKop} />) лишиться окремим рядком у балансі Батька
          </li>
        ) : null}
      </ul>
    </ConfirmPanel>
  );
}
