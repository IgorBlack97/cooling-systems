export const ORDER_STATUSES = ["accepted", "shipped", "done", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

// What the owner switches between; cancelling is a separate, confirmed action.
export const OPEN_STATUSES = ["accepted", "shipped", "done"] as const satisfies OrderStatus[];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  accepted: "Прийняте",
  shipped: "Відправлене",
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
