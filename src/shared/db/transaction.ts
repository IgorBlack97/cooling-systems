import type { PoolConnection } from "mysql2/promise";
import { getPool } from "./pool";

// Commits when `run` resolves, rolls back when it throws.
export async function withTransaction<T>(run: (connection: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await run(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
