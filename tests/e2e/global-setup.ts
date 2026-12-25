import { mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { createAuthService } from "../../src/modules/auth/app/service";
import { createDb } from "../../src/shared/db/client";
import { ACCOUNTS, E2E_DB_URL, PASSWORD } from "./db";
import { seedDashboardData } from "./seed";

/** A fresh migrated database with the test accounts; runs before the first request reaches the server. */
export default async function globalSetup() {
  mkdirSync(dirname(E2E_DB_URL), { recursive: true });
  for (const suffix of ["", "-wal", "-shm"]) rmSync(`${E2E_DB_URL}${suffix}`, { force: true });
  const db = createDb(E2E_DB_URL);
  migrate(db, { migrationsFolder: "./migrations" });
  // The lockout scenarios need their own throw-away accounts, so the two-account limit of the product is lifted here.
  const auth = createAuthService({ db, accountLimit: ACCOUNTS.length });
  for (const login of ACCOUNTS) await auth.createAccount({ login, password: PASSWORD });
  seedDashboardData(db);
  db.$client.close();
}
