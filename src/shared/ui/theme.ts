export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_KEY = "cooling-crm.theme";
export const THEME_EVENT = "cooling-crm:theme";

// Runs in the page before the first paint, so a dark page never flashes white.
export const THEME_SCRIPT = `(() => {
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    let theme = null;
    try { theme = window.localStorage.getItem("${THEME_KEY}"); } catch {}
    const dark = theme === "dark" || (theme === "system" && system.matches);
    document.documentElement.classList.toggle("dark", dark);
  };
  apply();
  system.addEventListener("change", apply);
  window.addEventListener("storage", apply);
  window.addEventListener("${THEME_EVENT}", apply);
})();`;
