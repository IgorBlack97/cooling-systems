import type { Db } from "../../../shared/db/client";
import { parseKopecks, parseTaxCoeffHundredths } from "../domain/parse";
import { getSettingsRow, updateSettingsRow } from "../infra/settings-repo";

export type Settings = { taxCoeffHundredths: number; pricePerGramKop: number };

export type SettingsDeps = { db: Db; now?: () => Date };

export function createSettingsService({ db, now = () => new Date() }: SettingsDeps) {
  return {
    getSettings(): Settings {
      const row = getSettingsRow(db);
      return { taxCoeffHundredths: row.taxCoeffHundredths, pricePerGramKop: row.pricePerGramKop };
    },

    /** Only the settings row changes: existing orders keep their own snapshots (ADR-0005). */
    saveSettings(input: { taxCoeff: string; pricePerGram: string }): Settings {
      const taxCoeffHundredths = parseTaxCoeffHundredths(input.taxCoeff);
      const pricePerGramKop = parseKopecks(input.pricePerGram, "price_per_gram");
      updateSettingsRow(db, { taxCoeffHundredths, pricePerGramKop, updatedAt: now().toISOString() });
      return { taxCoeffHundredths, pricePerGramKop };
    },
  };
}
export type SettingsService = ReturnType<typeof createSettingsService>;
