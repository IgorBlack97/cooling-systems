import { listBatchFacts, listPartFacts } from "@/modules/inventory";
import { listOrderFacts } from "@/modules/orders";
import type { Facts } from "../domain/statistics";

export async function getFacts(): Promise<Facts> {
  const [orders, parts, batches] = await Promise.all([listOrderFacts(), listPartFacts(), listBatchFacts()]);
  return { orders, parts, batches };
}
