"use client";

import { useSyncExternalStore } from "react";
import { SelectField } from "@/shared/ui/select-field";
import { type Theme, THEME_EVENT, THEME_KEY, THEMES } from "@/shared/ui/theme";
import { notify } from "@/shared/ui/toast";

const LABELS: Record<Theme, string> = { light: "Світла", dark: "Темна", system: "Як у системі" };

function read(): Theme {
  try {
    return THEMES.find((theme) => theme === window.localStorage.getItem(THEME_KEY)) ?? "light";
  } catch {
    return "light";
  }
}

function subscribe(listener: () => void) {
  window.addEventListener(THEME_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(THEME_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function ThemeField() {
  const theme = useSyncExternalStore(subscribe, read, () => "light");

  function choose(next: string) {
    try {
      window.localStorage.setItem(THEME_KEY, next);
      window.dispatchEvent(new Event(THEME_EVENT));
    } catch {
      // The browser refuses to store anything, for example in a private window.
      notify("Не вдалося зберегти тему");
    }
  }

  return (
    <section className="rounded-xl border bg-card p-4 md:max-w-md md:p-6">
      <SelectField
        label="Тема"
        value={theme}
        items={THEMES.map((value) => ({ value, label: LABELS[value] }))}
        onChange={choose}
      />
    </section>
  );
}
