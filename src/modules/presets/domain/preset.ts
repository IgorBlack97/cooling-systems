import { z } from "zod";
import type { PartKind } from "@/shared/lib/parts";
import { decimalField, integerField } from "@/shared/lib/validation";

// What a new order is filled with, for one kit.
export type Preset = {
  id: number;
  name: string;
  weightGrams: string;
  counts: Record<PartKind, number>;
};

const count = integerField("Кількість — ціле число від 0 до 1000", { min: 0, max: 1000 });

// Limits follow the column sizes; the name becomes the kit name of an order.
export const presetSchema = z.object({
  name: z.string().trim().min(1, "Вкажіть назву").max(255, "Назва — до 255 символів"),
  weightGrams: decimalField("Вкажіть вагу — число від 0", { max: "99999999.99", scale: 2 }),
  counts: z.object({
    cooler: count,
    control_board: count,
    power_supply: count,
    plug: count,
    extension_cord: count,
  }),
});

export type PresetData = z.output<typeof presetSchema>;
export type PresetInput = z.input<typeof presetSchema>;
