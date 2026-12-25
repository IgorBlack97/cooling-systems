import type { ReactNode } from "react";
import { formatMoney } from "@/shared/money";
import { Badge } from "@/shared/ui/badge";
import { Checkbox } from "@/shared/ui/checkbox";
import type { Order } from "../data/orders";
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
  render: (order: OrderRow, controls: RowControls) => ReactNode;
};

const money = (key: string, label: string, value: (order: OrderRow) => string): Column => ({
  key,
  label,
  money: true,
  render: (order) => formatMoney(value(order)),
});

// Every column of the list except the order number.
export const COLUMNS: Column[] = [
  { key: "date", label: "Дата", render: (order) => order.date },
  { key: "ttn", label: "ТТН", render: (order) => order.ttn },
  { key: "customer", label: "Клієнт", render: (order) => order.customerName ?? "—" },
  { key: "kit", label: "Назва", render: (order) => order.kitName ?? "—" },
  money("sale", "Ціна", (order) => order.salePrice),
  money("cost", "Собівартість", (order) => order.cost),
  money("afterTax", "Після податку", (order) => order.afterTax),
  money("margin", "Націнка", (order) => order.margin),
  money("contractor", "Підряднику", (order) => order.contractorManual ?? order.contractorAuto),
  {
    key: "status",
    label: "Стан",
    // A cancelled or deleted order has nothing to switch.
    render: (order, { busy, setStatus }) =>
      refusal(order, "status") ? (
        <Badge variant={order.status === "cancelled" ? "destructive" : "secondary"}>
          {STATUS_LABELS[order.status]}
        </Badge>
      ) : (
        <StatusSelect order={order} disabled={busy} onChange={(status) => setStatus(order, status)} />
      ),
  },
  {
    key: "paid",
    label: "Виплачено",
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
