import { resolve } from "node:path";

/** The latency run has its own database, so the 2 000 test orders never touch the e2e data. */
export const PERF_DB_URL = resolve("data/perf.db");
export const PERF_PORT = 3101;
export const PERF_ORDERS = 2000;
export const PERF_BATCHES = 500;
export const PERF_PASSWORD = "correct horse battery";
