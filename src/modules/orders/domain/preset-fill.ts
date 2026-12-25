import Decimal from "decimal.js";
import type { Preset } from "@/modules/presets";
import { PART_KINDS, type PartKind } from "@/shared/lib/parts";
import { formatPlain } from "@/shared/money";
import type { OrderInput } from "./order-schema";
import type { PartOption } from "./part-options";

// Units the stock could not give.
export type MissingParts = { kind: PartKind; quantity: number }[];

export type PresetFill = {
  patch: Pick<OrderInput, "kitName" | "weightGrams" | "parts">;
  missing: MissingParts;
};

// Takes the parts from the oldest batches first, as many as the stock has.
export function fillFromPreset(preset: Preset, kitCount: string, options: readonly PartOption[]): PresetFill {
  // An unfinished count is one kit until it is typed.
  const kits = /^\d+$/.test(kitCount.trim()) ? Math.max(1, Number(kitCount)) : 1;
  const oldestFirst = options.toSorted((a, b) => a.batchId - b.batchId);
  const parts: OrderInput["parts"] = [];
  const missing: PresetFill["missing"] = [];

  for (const kind of PART_KINDS) {
    let needed = preset.counts[kind] * kits;
    for (const option of oldestFirst) {
      if (option.kind !== kind) continue;
      const quantity = Math.min(needed, option.available);
      if (quantity === 0) continue;
      parts.push({ batchId: option.batchId, quantity: String(quantity) });
      needed -= quantity;
    }
    if (needed > 0) missing.push({ kind, quantity: needed });
  }

  const weightGrams = formatPlain(new Decimal(preset.weightGrams).times(kits));
  return { patch: { kitName: preset.name, weightGrams, parts }, missing };
}

// After the kit count changes: only what the owner has not edited since the last fill.
export function refillPatch(values: OrderInput, last: PresetFill, next: PresetFill): Partial<OrderInput> {
  return {
    ...(values.weightGrams === last.patch.weightGrams && { weightGrams: next.patch.weightGrams }),
    // The same array means the lines were not touched.
    ...(values.parts === last.patch.parts && { parts: next.patch.parts }),
  };
}
