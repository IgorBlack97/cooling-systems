import { readFileSync } from "node:fs";
import { type ImportConfig, runImport } from "../modules/import/app";
import { getDb } from "../shared/db/instance";
import { AppError } from "../shared/errors";

const USAGE = `Usage: import <file.xlsx> [--config <config.json>] [--write]

Without --write this is a dry run: it prints the report and writes nothing.
--write transfers everything in one transaction, only into an empty database, only when no row
waits for a decision and the report matches the "expect" totals of the config.

Config (JSON):
  "colorRules": { "FF00FF00": { "payment": "paid", "delivery": "received", "payoutGiven": true } }   colour -> state
  "decisions":  { "<sheet row>": DECISION }, for an order row that waits:
      { "payment": "paid|unpaid", "delivery": "not_shipped|shipped|received", "payoutGiven": true|false }   the state (all three)
      { "values": { "sourceName": "...", "saleKop": 0, "costKop": 0, ... } }   missing values; the colour rule still gives the state
      { "skip": true }   leave the row out (it is named in the report; subtract it from "expect")
  "batchDecisions": { "<sheet row>:<cooler|controller|psu|extra>": { "accept": true } | { "values": { "name": "...", "unitPriceKop": 0, "quantity": 0, "remaining": 0 } } | { "skip": true } }
  "expect":     { "ordersCount": 0, "saleTotalKop": 0, "costTotalKop": 0, "owedToFatherKop": 0, "batchesCount": 0 }   batchesCount is optional
  "layout":     { "payoutColumn": "BK", "taxCoeffColumn": "BL" }

The profit of a transferred order is sale x coefficient - cost (the sheet's "Націнка" column is not read); the payout is read
from "payoutColumn" when it is named, otherwise derived from the profit (profit - 100 UAH, not below 0).`;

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
      const what = p.orderNumber ? ` (замовлення ${p.orderNumber})` : p.block ? ` (блок ${p.block}, ключ рішення "${p.rowNo}:${p.block}")` : "";
      console.log(`  рядок ${p.rowNo}${what}, колір ${p.color ?? "—"}: ${p.reason}, ${p.detail}`);
    }
  }
  if (report.skipped.length > 0) {
    console.log(`Пропущено за рішенням Власника (${report.skipped.length}):`);
    for (const k of report.skipped) {
      const what =
        k.kind === "batch"
          ? `партія, блок ${k.block}`
          : `замовлення ${k.orderNumber ?? "без номера"}${k.saleKop !== undefined ? `, продаж ${uah(k.saleKop)}` : ""}${k.costKop !== undefined ? `, собівартість ${uah(k.costKop)}` : ""}`;
      console.log(`  рядок ${k.rowNo}: ${what}`);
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
