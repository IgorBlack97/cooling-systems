import { cookies } from "next/headers";
import { listPresets, PresetsView } from "@/modules/presets";
import { getSettings, SettingsForm } from "@/modules/settings";
import { readAccess, readSession, SESSION_COOKIE } from "@/shared/lib/access";
import { Button } from "@/shared/ui/button";
import { ThemeField } from "@/shared/ui/theme-field";

// Reads the database on every request; the build runs without one.
export const dynamic = "force-dynamic";

// Null on the owner's computer, where there is no login.
async function currentSession() {
  const access = readAccess(process.env);
  return access && readSession(access, (await cookies()).get(SESSION_COOKIE)?.value);
}

export default async function SettingsPage() {
  const [settings, presets, session] = await Promise.all([getSettings(), listPresets(), currentSession()]);

  return (
    <main className="flex flex-col gap-6 p-4 md:p-8">
      <h1 className="text-2xl font-semibold">Налаштування</h1>
      <SettingsForm settings={settings} />
      <PresetsView presets={presets} />
      <ThemeField />
      {session && (
        <form
          action="/api/logout"
          method="post"
          className="flex items-center justify-between gap-4 rounded-xl border bg-card p-4 md:max-w-md md:p-6"
        >
          <span className="min-w-0 break-words">Ви увійшли як {session.login}</span>
          <Button type="submit" variant="outline">
            Вийти
          </Button>
        </form>
      )}
    </main>
  );
}
