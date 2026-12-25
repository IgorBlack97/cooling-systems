// The kinds of parts, in the order the screens show them.
export const PART_KINDS = ["cooler", "control_board", "power_supply", "plug", "extension_cord"] as const;

export type PartKind = (typeof PART_KINDS)[number];

export const PART_KIND_LABELS: Record<PartKind, { one: string; many: string }> = {
  cooler: { one: "Кулер", many: "Кулери" },
  control_board: { one: "Плата керування", many: "Плати керування" },
  power_supply: { one: "Блок живлення", many: "Блоки живлення" },
  plug: { one: "Штекер", many: "Штекери" },
  extension_cord: { one: "Подовжувач", many: "Подовжувачі" },
};
