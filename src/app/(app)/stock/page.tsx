import { inventory } from "../../../modules/inventory/app";
import { StockView } from "../../_components/stock-view";
import { requireSession } from "../../_lib/session";

export default async function StockPage() {
  await requireSession();
  const stock = inventory();
  const storeNames = Object.fromEntries(stock.listStores({ includeArchived: true }).map((s) => [s.id, s.name]));
  return <StockView stock={stock.getStock()} storeNames={storeNames} />;
}
