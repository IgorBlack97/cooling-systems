import { readFileSync } from "node:fs";
import { type ImportConfig, runImport } from "../modules/import/app";
import { getDb } from "../shared/db/instance";
import { AppError } from "../shared/errors";

const USAGE = `Usage: import <file.xlsx> [--config <config.json>] [--write]

Without --write this is a dry run: it prints the report and writes nothing.
--write transfers everything in one transaction, only into an empty database, only when no row
waits for a decision and the report matches the "expect" totals of the config.

Config (JSON): { "colorRules": { "FF00FF00": { "payment": "paid", "delivery": "received", "payoutGiven": true } },
  "decisions": { "<sheet row>": { "payment": "...", "delivery": "...", "payoutGiven": false } },
  "expect": { "ordersCount": 0, "saleTotalKop": 0, "costTotalKop": 0, "owedToFatherKop": 0 },
  "layout": { "payoutColumn": "BK", "taxCoeffColumn": "BL" } }`;

const uah = (kop: number) => `${Math.trunc(kop / 100)},${String(Math.abs(kop % 100)).padStart(2, "0")} грн`;

function parseArgs(argv: string[]) {
  const write = argv.includes("--write");
  const configAt = argv.indexOf("--config");
  const configPath = configAt >= 0 ? argv[configAt + 1] : undefined;
  const file = argv.find((a, i) => !a.startsWith("--") && argv[i - 1] !== "--config");
  return { write, configPath, file };
}

function main(argv: string[]): number {
  const { write, configPath, file } = parseArgs(argv);
  if (!file || (argv.includes("--config") && !configPath)) {
    console.error(USAGE);
    return 2;
  }
  const config = (configPath ? JSON.parse(readFileSync(configPath, "utf8")) : {}) as ImportConfig;
  const { written, report, reconciliation, warnings } = runImport({ db: getDb(), file, write, config });

  console.log(written ? "ПЕРЕНЕСЕНО" : "ПРОБНИЙ ПРОГІН (нічого не записано)");
  console.log(`Замовлень: ${report.ordersCount}`);
  console.log(`Сума продажу: ${uah(report.saleTotalKop)}`);
  console.log(`Сума собівартості: ${uah(report.costTotalKop)}`);
  console.log(`Невіддано Батькові: ${uah(report.owedToFatherKop)}`);
  console.log(`Партій: ${report.batchesCount}`);
  for (const w of warnings) console.log(`Увага: ${w}`);
  if (reconciliation) {
    console.log(reconciliation.matches ? "Звіт збігається із сумами таблиці." : "Звіт НЕ збігається із сумами таблиці:");
    for (const d of reconciliation.differences) console.log(`  ${d.field}: у звіті ${d.reported}, у таблиці ${d.expected}`);
  }
  if (report.pending.length > 0) {
    console.log(`Рядки, що чекають рішення Власника (${report.pending.length}):`);
    for (const p of report.pending) {
      console.log(`  рядок ${p.rowNo}${p.orderNumber ? ` (замовлення ${p.orderNumber})` : ""}, колір ${p.color ?? "—"}: ${p.reason}, ${p.detail}`);
    }
  }
  return report.pending.length > 0 || reconciliation?.matches === false ? 3 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof AppError ? `${error.code}: ${error.message}` : error);
  process.exitCode = 1;
}
