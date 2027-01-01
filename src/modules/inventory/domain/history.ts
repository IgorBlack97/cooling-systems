import { PART_KIND_LABELS, type PartKind } from "@/shared/lib/parts";
import { formatMoney, type PriceMode } from "@/shared/money";
import type { Batch } from "./batch";

export type BatchEventKind = "created" | "edited" | "written_off" | "restored" | "taken" | "returned";

type Price = { mode: PriceMode; amount: string };

export type BatchChange =
  | { field: "kind"; from: PartKind; to: PartKind }
  | { field: "name"; from: string; to: string }
  | { field: "shop"; from: string | null; to: string | null }
  | { field: "trackingNumbers"; from: string[]; to: string[] }
  | { field: "quantity" | "remaining"; from: number; to: number }
  | { field: "price"; from: Price; to: Price }
  | { field: "received"; from: boolean; to: boolean };

export type BatchEvent = {
  id: number;
  kind: BatchEventKind;
  actor: string | null;
  // Units bought, taken, returned or written off; null for an edit.
  quantity: number | null;
  // The order that took the units or gave them back.
  orderId: number | null;
  changes: BatchChange[];
  createdAt: Date;
};

// What an edit changes, in the order of the form.
export function batchChanges(before: Batch, after: Batch): BatchChange[] {
  const price = (batch: Batch): Price => ({ mode: batch.priceMode, amount: batch.priceAmount });
  const changes: BatchChange[] = [
    { field: "kind", from: before.kind, to: after.kind },
    { field: "name", from: before.name, to: after.name },
    { field: "shop", from: before.shop, to: after.shop },
    { field: "trackingNumbers", from: before.trackingNumbers, to: after.trackingNumbers },
    { field: "quantity", from: before.quantity, to: after.quantity },
    { field: "price", from: price(before), to: price(after) },
    { field: "remaining", from: before.remaining, to: after.remaining },
    { field: "received", from: before.receivedAt !== null, to: after.receivedAt !== null },
  ];
  return changes.filter(({ from, to }) => JSON.stringify(from) !== JSON.stringify(to));
}

const TITLES: Record<BatchEventKind, string> = {
  created: "Додано партію",
  edited: "Змінено партію",
  written_off: "Списано залишок",
  restored: "Скасовано списання",
  taken: "Взято на замовлення",
  returned: "Повернуто із замовлення",
};

export function batchEventTitle({ kind, quantity }: Pick<BatchEvent, "kind" | "quantity">): string {
  return quantity === null ? TITLES[kind] : `${TITLES[kind]}: ${quantity} шт.`;
}

const receivedText = (received: boolean) => (received ? "отримана" : "в дорозі");
const priceText = ({ mode, amount }: Price) => `${formatMoney(amount)} грн ${mode === "total" ? "за все" : "за штуку"}`;

export function batchChangeText(change: BatchChange): { label: string; from: string; to: string } {
  switch (change.field) {
    case "kind":
      return { label: "Вид", from: PART_KIND_LABELS[change.from].one, to: PART_KIND_LABELS[change.to].one };
    case "name":
      return { label: "Назва", from: change.from, to: change.to };
    case "shop":
      return { label: "Магазин", from: change.from ?? "—", to: change.to ?? "—" };
    case "trackingNumbers":
      return { label: "Трек-номери", from: change.from.join(", ") || "—", to: change.to.join(", ") || "—" };
    case "quantity":
      return { label: "Кількість", from: `${change.from} шт.`, to: `${change.to} шт.` };
    case "remaining":
      return { label: "Залишок", from: `${change.from} шт.`, to: `${change.to} шт.` };
    case "price":
      return { label: "Ціна", from: priceText(change.from), to: priceText(change.to) };
    case "received":
      return { label: "Стан", from: receivedText(change.from), to: receivedText(change.to) };
  }
}
