import { orders } from "../../../modules/orders/app";
import { Card } from "../../_components/ui/card";
import { kopToInput } from "../../_lib/format";
import { requireSession } from "../../_lib/session";
import { saveSettingsAction } from "./actions";
import { SettingsForm } from "./settings-form";

/** Hundredths as the text of the field: 93 → «0,93». */
const coeffText = (hundredths: number) => `${Math.trunc(hundredths / 100)},${String(hundredths % 100).padStart(2, "0")}`;

export default async function SettingsPage() {
  await requireSession();
  const settings = orders().getSettings();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Налаштування</h1>
      <Card>
        <SettingsForm
          defaults={{ taxCoeff: coeffText(settings.taxCoeffHundredths), pricePerGram: kopToInput(settings.pricePerGramKop) }}
          action={saveSettingsAction}
        />
      </Card>
    </div>
  );
}
