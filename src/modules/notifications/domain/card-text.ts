import { type CardOrder, STATUS_LABELS } from "@/modules/orders";

// Plain text without parse_mode, so a kit name or a tracking number never needs escaping.
export function cardText(order: CardOrder): string {
  return [
    `Замовлення №${order.id}`,
    order.kitName && `Комплект: ${order.kitName}`,
    `ТТН: ${order.ttn}`,
    order.deletedAt ? "Видалено" : `Стан: ${order.status === "done" ? "✅ " : ""}${STATUS_LABELS[order.status]}`,
  ]
    .filter(Boolean)
    .join("\n");
}
