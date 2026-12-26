import { type CardOrder, carrierName, formatTtn, STATUS_LABELS, trackingUrl } from "@/modules/orders";

// Plain text without parse_mode, so a kit name or a tracking number never needs escaping.
// The checks let the reader skip finished orders: one for done, two once it is paid for too.
function stateText({ status, paidAt }: CardOrder): string {
  if (status !== "done") return STATUS_LABELS[status];
  return paidAt ? "✅ ✅ Виконане й виплачене" : `✅ ${STATUS_LABELS.done}`;
}

export function cardText(order: CardOrder): string {
  const carrier = carrierName(order.ttn);
  return [
    `Замовлення №${order.id}`,
    order.kitName && `Комплект: ${order.kitName}`,
    carrier ? `ТТН: ${formatTtn(order.ttn)} (${carrier})` : `ТТН: ${formatTtn(order.ttn)}`,
    order.deletedAt ? "Видалено" : `Стан: ${stateText(order)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

// Makes the tracking number of a card a link. It is read from the text itself,
// so the link changes only together with the text the sender compares.
export function cardLinks(text: string) {
  const match = /^ТТН: (.+) \((?:Нова пошта|Укрпошта|Міст)\)$/m.exec(text);
  const url = match && trackingUrl(match[1]);
  // Telegram counts offsets in UTF-16 units, as string positions do.
  return url ? [{ type: "text_link", offset: match.index + "ТТН: ".length, length: match[1].length, url }] : [];
}
