export const KINDS = ["components", "presets", "sources", "stores"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_LABELS: Record<Kind, { plural: string; singular: string }> = {
  components: { plural: "Компоненти", singular: "Компонент" },
  presets: { plural: "Пресети", singular: "Пресет" },
  sources: { plural: "Джерела замовлень", singular: "Джерело замовлень" },
  stores: { plural: "Магазини", singular: "Магазин" },
};

export const isKind = (value: string | undefined): value is Kind => KINDS.some((k) => k === value);
