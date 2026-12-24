import { mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { createAuthService } from "../../src/modules/auth/app/service";
import { createDb } from "../../src/shared/db/client";
import { PERF_DB_URL, PERF_PASSWORD } from "./db";
import { seedPerfData } from "./seed";

export default async function globalSetup() {
  mkdirSync(dirname(PERF_DB_URL), { recursive: true });
  for (const suffix of ["", "-wal", "-shm"]) rmSync(`${PERF_DB_URL}${suffix}`, { force: true });
  const db = createDb(PERF_DB_URL);
  migrate(db, { migrationsFolder: "./migrations" });
  await createAuthService({ db }).createAccount({ login: "owner", password: PERF_PASSWORD });
  seedPerfData(db);
  db.$client.close();
}
