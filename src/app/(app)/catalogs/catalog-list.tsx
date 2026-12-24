import Link from "next/link";
import { Alert } from "../../_components/ui/alert";
import { DataList } from "../../_components/ui/data-list";
import { StatusBadge } from "../../_components/ui/status-badge";
import { Tabs } from "../../_components/ui/tabs";
import { KIND_LABELS, KINDS, type Kind } from "./kinds";

export type CatalogRow = { id: string; name: string; archived: boolean; detail: string };

const BUTTON_LINK =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700";

const listHref = (kind: Kind, archived: boolean) => `/catalogs?tab=${kind}${archived ? "&archived=1" : ""}`;

/** SCR-10: one tab per catalog, archived records behind a switch, a row links to its screen. */
export function CatalogList({ kind, rows, showArchived, error }: { kind: Kind; rows: CatalogRow[]; showArchived: boolean; error?: string }) {
  const newHref = `/catalogs/${kind}/new`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Довідники</h1>
        <Link href={newHref} className={BUTTON_LINK}>
          Додати
        </Link>
      </div>

      <Tabs label="Довідники" current={kind} items={KINDS.map((k) => ({ key: k, label: KIND_LABELS[k].plural, href: listHref(k, showArchived) }))} />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <div>
        <Link href={listHref(kind, !showArchived)} className="text-sm text-brand-700 hover:underline">
          {showArchived ? "Сховати архівні" : "Показати архівні"}
        </Link>
      </div>

      <DataList
        rows={rows}
        rowKey={(r) => r.id}
        rowHref={(r) => `/catalogs/${kind}/${r.id}`}
        empty={{
          title: "Додайте перший запис",
          hint: `У довіднику «${KIND_LABELS[kind].plural}» ще немає записів.`,
          action: (
            <Link href={newHref} className={BUTTON_LINK}>
              Додати
            </Link>
          ),
        }}
        columns={[
          { key: "name", header: "Назва", primary: true, render: (r) => r.name },
          { key: "detail", header: "", render: (r) => r.detail },
          { key: "archived", header: "Стан", render: (r) => (r.archived ? <StatusBadge status="archived" /> : null) },
        ]}
      />
    </div>
  );
}
