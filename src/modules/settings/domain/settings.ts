import { z } from "zod";
import { decimalField } from "@/shared/lib/validation";

export type Settings = {
  gramPrice: string;
  taxPercent: string;
  ownerFeePerKit: string;
};

// Limits follow the CHECK constraints and column sizes of the settings table.
export const settingsSchema = z.object({
  gramPrice: decimalField("Ціна грама — число від 0", { max: "999999.9999", scale: 4 }),
  taxPercent: decimalField("Податок — від 0 до 100%", { max: "100", scale: 2 }),
  ownerFeePerKit: decimalField("Комісія — число від 0", { max: "9999999999.99", scale: 2 }),
});
