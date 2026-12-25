import { getSettings, SettingsForm } from "@/modules/settings";

// Reads the database on every request; the build runs without one.
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  return (
    <main className="flex flex-col gap-6 p-8">
      <h1 className="text-2xl font-semibold">Налаштування</h1>
      <SettingsForm settings={await getSettings()} />
    </main>
  );
}
