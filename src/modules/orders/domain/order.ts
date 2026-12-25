export const ORDER_STATUSES = ["in_progress", "done", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  in_progress: "В роботі",
  done: "Виконане",
  cancelled: "Скасоване",
};

export const SOURCES = ["olx", "shafa", "viber", "tg", "mono", "other"] as const;
export type Source = (typeof SOURCES)[number];

export const SOURCE_LABELS: Record<Source, string> = {
  olx: "ОЛХ",
  shafa: "Shafa",
  viber: "Viber",
  tg: "TG",
  mono: "Mono",
  other: "Інше",
};
