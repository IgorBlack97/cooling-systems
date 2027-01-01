import type { Source } from "@/modules/orders";
import { SOURCE_LABELS } from "@/modules/orders";

const money = new Intl.NumberFormat("uk-UA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const number = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat("uk-UA", { notation: "compact", maximumFractionDigits: 1 });

const NONE = "—";

// Sums are long here, so unlike in an order their thousands are apart.
export const showMoney = (value: string | null) => (value === null ? NONE : money.format(Number(value)));
export const showNumber = (value: number | null) => (value === null ? NONE : number.format(value));
export const showPercent = (value: number | null) => (value === null ? NONE : `${number.format(value)}%`);
export const showDays = (value: number | null) => (value === null ? NONE : `${number.format(value)} дн.`);
export const showKilograms = (grams: string) => `${number.format(Number(grams) / 1000)} кг`;
export const showCompact = (value: number) => (Math.abs(value) < 10_000 ? number.format(value) : compact.format(value));

// An arrow and not a colour: more cost is not good, more sales are.
export function showChange(value: number | null): string {
  if (value === null) return NONE;
  if (value === 0) return "0%";
  return `${value > 0 ? "▲" : "▼"} ${number.format(Math.abs(value))}%`;
}

export const sourceLabel = (source: Source | null) => (source ? SOURCE_LABELS[source] : "Не вказано");

export const MONTHS = [
  "Січень", "Лютий", "Березень", "Квітень", "Травень", "Червень",
  "Липень", "Серпень", "Вересень", "Жовтень", "Листопад", "Грудень",
];
export const SHORT_MONTHS = ["Січ", "Лют", "Бер", "Кві", "Тра", "Чер", "Лип", "Сер", "Вер", "Жов", "Лис", "Гру"];
