import { AppError } from "../../../shared/errors";

/**
 * The owner's decisions arrive as hand-written JSON. They are checked as a whole before anything is mapped or written,
 * so a typo (`"skip": false`, `"payment": "Paid"`) is refused by name instead of changing a row in a way nobody meant (AC-41).
 */

const PAYMENTS = ["unpaid", "paid"];
const DELIVERIES = ["not_shipped", "shipped", "received"];
const BLOCKS = ["cooler", "controller", "psu", "extra"];
const STATE_KEYS = ["payment", "delivery", "payoutGiven"];
const ORDER_VALUES = ["sourceName", "customerName", "trackingNumber", "saleKop", "costKop", "taxCoeffHundredths", "netProfitKop", "payoutKop"];
const ORDER_TEXT_VALUES = ["sourceName", "customerName", "trackingNumber"];
const BATCH_VALUES = ["name", "store", "purchaseDate", "quantity", "remaining", "unitPriceKop"];
const BATCH_TEXT_VALUES = ["name", "store", "purchaseDate"];

const refuse = (where: string, why: string): never => {
  throw new AppError("import.invalid_config", `Рішення для ${where} не прийнято: ${why}`);
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function checkValues(where: string, values: unknown, allowed: string[], text: string[]): void {
  if (!isRecord(values)) return refuse(where, "values має бути об'єктом");
  for (const [key, value] of Object.entries(values)) {
    if (!allowed.includes(key)) refuse(where, `невідоме поле у values: ${key}`);
    if (text.includes(key) ? value !== null && typeof value !== "string" : !Number.isSafeInteger(value)) {
      refuse(where, `поле ${key} має ${text.includes(key) ? "бути текстом" : "бути цілим числом (копійки чи кількість)"}`);
    }
  }
}

export function assertValidDecisions(decisions: unknown, batchDecisions: unknown): void {
  if (decisions !== undefined) {
    if (!isRecord(decisions)) return refuse("замовлень", "decisions має бути об'єктом");
    for (const [row, decision] of Object.entries(decisions)) {
      const where = `рядка ${row}`;
      if (!/^[1-9]\d*$/.test(row)) refuse(where, "ключ має бути номером рядка таблиці");
      if (!isRecord(decision)) return refuse(where, "рішення має бути об'єктом");
      const keys = Object.keys(decision);
      if ("skip" in decision) {
        if (decision.skip !== true || keys.length !== 1) refuse(where, "skip має бути true і без інших полів; щоб не пропускати рядок, приберіть skip");
        continue;
      }
      for (const key of keys) if (!STATE_KEYS.includes(key) && key !== "values") refuse(where, `невідоме поле: ${key}`);
      const given = STATE_KEYS.filter((key) => key in decision);
      if (given.length > 0) {
        if (given.length !== STATE_KEYS.length) refuse(where, "стан задається повністю: payment, delivery і payoutGiven разом");
        if (!PAYMENTS.includes(decision.payment as string)) refuse(where, `payment має бути ${PAYMENTS.join(" або ")}`);
        if (!DELIVERIES.includes(decision.delivery as string)) refuse(where, `delivery має бути ${DELIVERIES.join(", ")}`);
        if (typeof decision.payoutGiven !== "boolean") refuse(where, "payoutGiven має бути true або false");
      }
      if ("values" in decision) checkValues(where, decision.values, ORDER_VALUES, ORDER_TEXT_VALUES);
    }
  }
  if (batchDecisions !== undefined) {
    if (!isRecord(batchDecisions)) return refuse("партій", "batchDecisions має бути об'єктом");
    for (const [key, decision] of Object.entries(batchDecisions)) {
      const where = `партії ${key}`;
      const [row, block] = key.split(":");
      if (!/^[1-9]\d*$/.test(row ?? "") || !BLOCKS.includes(block ?? "")) refuse(where, `ключ має мати вигляд <рядок>:<блок>, блок: ${BLOCKS.join(", ")}`);
      if (!isRecord(decision)) return refuse(where, "рішення має бути об'єктом");
      for (const k of Object.keys(decision)) if (!["skip", "accept", "values"].includes(k)) refuse(where, `невідоме поле: ${k}`);
      if ("skip" in decision && (decision.skip !== true || Object.keys(decision).length !== 1)) refuse(where, "skip має бути true і без інших полів");
      if ("accept" in decision && decision.accept !== true) refuse(where, "accept має бути true; щоб не приймати, приберіть accept");
      if ("values" in decision) checkValues(where, decision.values, BATCH_VALUES, BATCH_TEXT_VALUES);
    }
  }
}
