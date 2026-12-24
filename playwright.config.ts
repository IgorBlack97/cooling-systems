import { defineConfig } from "@playwright/test";
import { E2E_DB_URL } from "./tests/e2e/db";

const PORT = 3100;

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  // One database serves both layouts, and specs change its data, so they run one after another.
  workers: 1,
  fullyParallel: false,
  webServer: {
    // `next start` does not work with `output: "standalone"`: run the standalone server as the Dockerfile does.
    command: "rm -rf .next/standalone/.next/static && mkdir -p .next/standalone/.next && cp -R .next/static .next/standalone/.next/static && node .next/standalone/server.js",
    // The server starts before the global setup creates the database, so readiness must not touch it.
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    env: { DATABASE_URL: E2E_DB_URL, PORT: String(PORT), HOSTNAME: "localhost" },
  },
  use: { baseURL: `http://localhost:${PORT}` },
  // The two layouts of the posture (spec §6): 360 px and 1 280 px.
  projects: [
    { name: "mobile", use: { viewport: { width: 360, height: 740 } } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
});
