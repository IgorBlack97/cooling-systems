import { listPresets, PresetsView } from "@/modules/presets";
import { getSettings, SettingsForm } from "@/modules/settings";
import { ThemeField } from "@/shared/ui/theme-field";

// Reads the database on every request; the build runs without one.
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [settings, presets] = await Promise.all([getSettings(), listPresets()]);

  return (
    <main className="flex flex-col gap-6 p-4 md:p-8">
      <h1 className="text-2xl font-semibold">Налаштування</h1>
      <SettingsForm settings={settings} />
      <PresetsView presets={presets} />
      <ThemeField />
    </main>
  );
}
