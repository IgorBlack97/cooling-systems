import type { ReactNode } from "react";
import { formatMoney } from "@/shared/money";
import { Badge } from "@/shared/ui/badge";
import type { Order } from "../data/orders";
import { STATUS_LABELS } from "../domain/order";

// `date` is formatted on the server, in the time zone of this computer.
export type OrderRow = Order & { date: string };

export type Column = {
  key: string;
  label: string;
  money?: boolean;
  render: (order: OrderRow) => ReactNode;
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
    render: (order) => (
      <Badge variant={order.status === "cancelled" ? "destructive" : "secondary"}>{STATUS_LABELS[order.status]}</Badge>
    ),
  },
  { key: "paid", label: "Виплачено", render: (order) => (order.paidAt ? "так" : "—") },
];
