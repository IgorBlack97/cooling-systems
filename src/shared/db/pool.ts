import mysql, { type Pool } from "mysql2/promise";

// Reused across hot reloads in development, so reloading does not leak connections.
const globalForDb = globalThis as unknown as { dbPool?: Pool };

export function getPool(): Pool {
  if (!globalForDb.dbPool) {
    const uri = process.env.DATABASE_URL;
    if (!uri) throw new Error("DATABASE_URL is not set, see .env.example");

    // The server is bound to 127.0.0.1 without TLS, so fetching its RSA key
    // for caching_sha2_password never crosses a network.
    globalForDb.dbPool = mysql.createPool({
      uri,
      allowPublicKeyRetrieval: true,
      // DATETIME columns hold UTC (the server session time zone).
      timezone: "Z",
    });
  }
  return globalForDb.dbPool;
}
