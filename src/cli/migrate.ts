import { AppError } from "../shared/errors";
import { runMigrations } from "../shared/db/migrate";

const file = process.env.DATABASE_URL ?? "./data/app.db";
const folder = process.env.MIGRATIONS_DIR ?? "./migrations";

try {
  runMigrations(file, folder);
  console.log(`Migrations applied to ${file}`);
} catch (error) {
  console.error(error instanceof AppError ? `${error.code}: ${error.message}` : error);
  process.exit(1);
}
