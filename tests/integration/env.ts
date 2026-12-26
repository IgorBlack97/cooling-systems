import { existsSync } from "node:fs";

// CI passes the variables directly, so the file is optional.
if (existsSync(".env")) process.loadEnvFile(".env");

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL is not set, see .env.example");

// Tests wipe their database, so refuse anything that is not a test database.
if (!new URL(url).pathname.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must point to a database ending in _test");
}

process.env.DATABASE_URL = url;

// A server started by a test must never reach the real group, whatever .env holds.
process.env.TELEGRAM_BOT_TOKEN = "";
process.env.TELEGRAM_CHAT_ID = "";
