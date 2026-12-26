import type { ReactNode } from "react";
import { formatMoney } from "@/shared/money";
import { Badge } from "@/shared/ui/badge";
import { Checkbox } from "@/shared/ui/checkbox";
import { CopyButton } from "@/shared/ui/copy-button";
import type { Order } from "../data/orders";
import { carrierName, formatTtn, trackingUrl } from "../domain/carrier";
import { STATUS_LABELS } from "../domain/order";
import { refusal } from "../domain/rules";
import { StatusSelect } from "./status-select";

// `date` is formatted on the server, in the time zone of this computer.
export type OrderRow = Order & { date: string };

// What the switches in a row do.
export type RowControls = {
  busy: boolean;
  setStatus: (order: OrderRow, status: string) => void;
  setPaid: (order: OrderRow, paid: boolean) => void;
};

export type Column = {
  key: string;
  label: string;
  money?: boolean;
  // Holds a switch, so a click there does not open the order.
  controls?: boolean;
  // The place in a card on a narrow screen.
  className?: string;
  render: (order: OrderRow, controls: RowControls) => ReactNode;
};

const money = (
  key: string,
  label: string,
  value: (order: OrderRow) => string,
  className?: string,
): Column => ({
  key,
  label,
  money: true,
  className,
  render: (order) => formatMoney(value(order)),
});

function TrackingNumber({ ttn }: { ttn: string }) {
  const url = trackingUrl(ttn);
  if (!url) return <span className="whitespace-nowrap">{formatTtn(ttn)}</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap underline underline-offset-4">
      {formatTtn(ttn)}
    </a>
  );
}

// Every column of the list except the order number.
export const COLUMNS: Column[] = [
  { key: "date", label: "Дата", render: (order) => order.date },
  {
    key: "ttn",
    label: "ТТН",
    render: (order) => (
      <>
        <span className="flex items-center gap-0.5">
          <TrackingNumber ttn={order.ttn} />
          <CopyButton value={order.ttn} label={`Скопіювати ТТН ${order.ttn}`} className="-my-1 size-6 max-md:size-7" />
        </span>
        <span className="block text-xs text-muted-foreground">{carrierName(order.ttn)}</span>
      </>
    ),
  },
  { key: "customer", label: "Клієнт", render: (order) => order.customerName ?? "—", className: "md:whitespace-normal" },
  { key: "kit", label: "Назва", render: (order) => order.kitName ?? "—", className: "max-md:col-span-6 md:min-w-40 md:whitespace-normal" },
  money("sale", "Ціна", (order) => order.salePrice, "font-medium max-md:col-start-1"),
  money("cost", "Собівартість", (order) => order.cost),
  money("afterTax", "Після податку", (order) => order.afterTax),
  money("margin", "Націнка", (order) => order.margin),
  money("contractor", "Підряднику", (order) => order.contractorManual ?? order.contractorAuto, "font-medium"),
  {
    key: "status",
    label: "Стан",
    controls: true,
    className: "max-md:col-start-1",
    // A cancelled or deleted order has nothing to switch.
    render: (order, { busy, setStatus }) =>
      refusal(order, "status") ? (
        <Badge variant={order.status === "cancelled" ? "destructive" : "secondary"} className="bg-card dark:bg-card">
          {STATUS_LABELS[order.status]}
        </Badge>
      ) : (
        <StatusSelect order={order} disabled={busy} onChange={(status) => setStatus(order, status)} />
      ),
  },
  {
    key: "paid",
    label: "Виплачено",
    controls: true,
    render: (order, { busy, setPaid }) =>
      refusal(order, "paid") ? (
        order.paidAt && order.status !== "cancelled" ? "так" : "—"
      ) : (
        <Checkbox
          className="bg-card"
          aria-label={`Виплачено за замовлення ${order.id}`}
          checked={Boolean(order.paidAt)}
          disabled={busy}
          onCheckedChange={(paid) => setPaid(order, paid)}
        />
      ),
  },
];
