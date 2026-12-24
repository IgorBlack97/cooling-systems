import { inventory } from "../../../modules/inventory/app";
import { orders } from "../../../modules/orders/app";
import { requireSession } from "../../_lib/session";
import { CatalogList, type CatalogRow } from "./catalog-list";
import { isKind, type Kind } from "./kinds";

type Props = { searchParams: Promise<{ tab?: string; archived?: string; error?: string }> };

function rowsOf(kind: Kind, includeArchived: boolean): CatalogRow[] {
  const stock = inventory();
  switch (kind) {
    case "components":
      return stock.listComponents({ includeArchived }).map((c) => ({
        id: c.id,
        name: c.name,
        archived: c.archivedAt !== null,
        detail: c.lowStockThreshold === null ? "без порога" : `поріг ${c.lowStockThreshold}`,
      }));
    case "presets":
      return stock.listPresets({ includeArchived }).map((p) => ({
        id: p.id,
        name: p.name,
        archived: p.archived,
        detail: p.items.map((i) => `${i.quantity} × ${i.name}`).join(", "),
      }));
    case "stores":
      return stock.listStores({ includeArchived }).map((s) => ({ id: s.id, name: s.name, archived: s.archivedAt !== null, detail: "" }));
    case "sources":
      return orders().listSources({ includeArchived }).map((s) => ({ id: s.id, name: s.name, archived: s.archivedAt !== null, detail: "" }));
  }
}

export default async function CatalogsPage({ searchParams }: Props) {
  await requireSession();
  const { tab, archived, error } = await searchParams;
  const kind: Kind = isKind(tab) ? tab : "components";
  const showArchived = archived === "1";
  return <CatalogList kind={kind} rows={rowsOf(kind, showArchived)} showArchived={showArchived} error={error} />;
}
