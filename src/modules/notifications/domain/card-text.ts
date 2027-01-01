import { type CardOrder, STATUS_LABELS } from "@/modules/orders";
import { carrierName, formatTtn, trackingUrl } from "@/shared/lib/carrier";

// Plain text without parse_mode, so a kit name or a tracking number never needs escaping.
const STATUS_MARKS: Record<CardOrder["status"], string> = {
  accepted: "📥",
  shipped: "🚚",
  done: "✅",
  cancelled: "❌",
};

// The marks tell the states apart at a glance; a done order gets a second one once it is paid for.
function stateText({ status, paidAt }: CardOrder): string {
  if (status === "done" && paidAt) return "✅ ✅ Виконане й виплачене";
  return `${STATUS_MARKS[status]} ${STATUS_LABELS[status]}`;
}

export function cardText(order: CardOrder): string {
  const carrier = carrierName(order.ttn);
  const details = [
    `Замовлення №${order.id}`,
    order.kitName && `Комплект: ${order.kitName}`,
    carrier ? `ТТН: ${formatTtn(order.ttn)} (${carrier})` : `ТТН: ${formatTtn(order.ttn)}`,
  ]
    .filter(Boolean)
    .join("\n");
  // An empty line keeps the state apart from what the order is.
  return `${details}\n\n${order.deletedAt ? "🗑  Видалено" : `Стан: ${stateText(order)}`}`;
}

// Makes the tracking number of a card a link. It is read from the text itself,
// so the link changes only together with the text the sender compares.
export function cardLinks(text: string) {
  const match = /^ТТН: (.+) \((?:Нова пошта|Укрпошта|Міст)\)$/m.exec(text);
  const url = match && trackingUrl(match[1]);
  // Telegram counts offsets in UTF-16 units, as string positions do.
  return url ? [{ type: "text_link", offset: match.index + "ТТН: ".length, length: match[1].length, url }] : [];
}
