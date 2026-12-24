import { resolve } from "node:path";

/** The e2e server and the global setup share this file; it is recreated on every run. Absolute: the standalone server changes its working directory. */
export const E2E_DB_URL = resolve("data/e2e.db");

export const PASSWORD = "correct horse battery";

/** One account per project for the lockout test, so the two projects never lock each other out. */
export const ACCOUNTS = ["owner", "father", "blocked-mobile", "blocked-desktop"] as const;
