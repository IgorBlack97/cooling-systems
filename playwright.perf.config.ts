import { defineConfig } from "@playwright/test";
import { PERF_DB_URL, PERF_PORT } from "./tests/perf/db";

// QG-4 (spec §6): run on its own database with 2 000 orders and 500 batches. `npm run test:perf`, after `npm run build`.
export default defineConfig({
  testDir: "./tests/perf",
  testMatch: "*.spec.ts",
  globalSetup: "./tests/perf/global-setup.ts",
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  webServer: {
    command: "rm -rf .next/standalone/.next/static && mkdir -p .next/standalone/.next && cp -R .next/static .next/standalone/.next/static && node .next/standalone/server.js",
    url: `http://localhost:${PERF_PORT}/login`,
    reuseExistingServer: false,
    env: { DATABASE_URL: PERF_DB_URL, PORT: String(PERF_PORT), HOSTNAME: "localhost" },
  },
  use: { baseURL: `http://localhost:${PERF_PORT}`, viewport: { width: 1280, height: 800 } },
});
