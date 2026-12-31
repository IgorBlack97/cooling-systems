import type { OrderPart } from "@/modules/inventory";
import { PART_KIND_LABELS, type PartKind } from "@/shared/lib/parts";
import { formatMoney, formatPlain } from "@/shared/money";
import type { SavedOrder } from "./form";
import { type OrderStatus, SOURCE_LABELS, STATUS_LABELS } from "./order";
import type { OrderState } from "./rules";

export type OrderEventKind = "created" | "edited" | "status" | "paid" | "unpaid" | "cancelled" | "deleted";

// A part keeps its name here: its batch may be gone when the history is read.
export type Change =
  | { field: "status"; from: OrderStatus; to: OrderStatus }
  | { field: keyof SavedOrder; from: SavedOrder[keyof SavedOrder]; to: SavedOrder[keyof SavedOrder] }
  | { field: "part"; kind: PartKind; name: string; from: number; to: number };

export type OrderEvent = {
  id: number;
  kind: OrderEventKind;
  actor: string | null;
  changes: Change[];
  createdAt: Date;
};

const hryvnias = (value: unknown) => `${formatMoney(value as string)} грн`;
const plain = (value: unknown) => String(value);

// The fields of the form in its order, with the same labels.
const FIELDS: Record<keyof SavedOrder, { label: string; show: (value: unknown) => string; empty?: string }> = {
  ttn: { label: "ТТН", show: plain },
  customerName: { label: "Клієнт", show: plain },
  phone: { label: "Телефон", show: plain },
  source: { label: "Джерело", show: (value) => SOURCE_LABELS[value as keyof typeof SOURCE_LABELS] },
  comment: { label: "Коментар", show: plain },
  kitName: { label: "Назва комплекту", show: plain },
  kitCount: { label: "Комплектів", show: plain },
  weightGrams: { label: "Вага", show: (value) => `${formatPlain(value as string)} г` },
  salePrice: { label: "Ціна продажу", show: hryvnias },
  extraCost: { label: "Додаткові витрати", show: hryvnias },
  gramPrice: { label: "Ціна грама", show: (value) => `${formatPlain(value as string, 2)} грн` },
  ownerFeePerKit: { label: "Комісія за комплект", show: hryvnias },
  taxPercent: { label: "Податок", show: (value) => `${formatPlain(value as string)}%` },
  taxExempt: { label: "Без податку", show: (value) => (value ? "так" : "ні") },
  contractorManual: { label: "Своя сума підряднику", show: hryvnias, empty: "автоматична" },
};

export type Snapshot = SavedOrder & OrderState & { parts: readonly OrderPart[] };

function partChanges(before: Snapshot["parts"], after: Snapshot["parts"]): Change[] {
  const quantities = new Map(after.map((part) => [part.batchId, part.quantity]));
  const known = new Set(before.map((part) => part.batchId));
  return [
    ...before.map((part) => ({ part, from: part.quantity, to: quantities.get(part.batchId) ?? 0 })),
    ...after.filter((part) => !known.has(part.batchId)).map((part) => ({ part, from: 0, to: part.quantity })),
  ]
    .filter(({ from, to }) => from !== to)
    .map(({ part, from, to }) => ({ field: "part", kind: part.kind, name: part.name, from, to }));
}

// What an action did to the order, or null when it left everything as it was.
export function describeChange(
  before: Snapshot,
  after: Snapshot,
): { kind: OrderEventKind; changes: Change[] } | null {
  if (!before.deletedAt && after.deletedAt) return { kind: "deleted", changes: [] };
  if (before.status !== after.status) {
    // Cancelling always zeroes the money, so only the fact is worth a record.
    if (after.status === "cancelled") return { kind: "cancelled", changes: [] };
    return { kind: "status", changes: [{ field: "status", from: before.status, to: after.status }] };
  }
  if (Boolean(before.paidAt) !== Boolean(after.paidAt)) return { kind: after.paidAt ? "paid" : "unpaid", changes: [] };

  const fields = (Object.keys(FIELDS) as (keyof SavedOrder)[])
    .filter((field) => before[field] !== after[field])
    .map((field) => ({ field, from: before[field], to: after[field] }));
  const changes = [...fields, ...partChanges(before.parts, after.parts)];
  return changes.length ? { kind: "edited", changes } : null;
}

const TITLES: Record<OrderEventKind, string> = {
  created: "Створено замовлення",
  edited: "Змінено замовлення",
  status: "Змінено стан",
  paid: "Позначено виплату підряднику",
  unpaid: "Знято позначку виплати",
  cancelled: "Скасовано замовлення",
  deleted: "Видалено замовлення",
};

export function eventTitle({ kind, changes }: Pick<OrderEvent, "kind" | "changes">): string {
  const [change] = changes;
  return change?.field === "status" ? `Позначено як «${STATUS_LABELS[change.to as OrderStatus]}»` : TITLES[kind];
}

export function changeText(change: Change): { label: string; from: string; to: string } {
  if (change.field === "status") {
    return { label: "Стан", from: STATUS_LABELS[change.from as OrderStatus], to: STATUS_LABELS[change.to as OrderStatus] };
  }
  if (change.field === "part") {
    const { kind, name, from, to } = change as Extract<Change, { field: "part" }>;
    return { label: `${PART_KIND_LABELS[kind].one} «${name}»`, from: `${from} шт.`, to: `${to} шт.` };
  }
  const { label, show, empty = "—" } = FIELDS[change.field];
  const text = (value: unknown) => (value === null ? empty : show(value));
  return { label, from: text(change.from), to: text(change.to) };
}
