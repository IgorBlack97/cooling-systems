import Link from "next/link";
import { notFound } from "next/navigation";
import { inventory } from "../../../../../modules/inventory/app";
import { orders } from "../../../../../modules/orders/app";
import { Alert } from "../../../../_components/ui/alert";
import { Button } from "../../../../_components/ui/button";
import { Card } from "../../../../_components/ui/card";
import { ConfirmPanel } from "../../../../_components/ui/confirm-panel";
import { StatusBadge } from "../../../../_components/ui/status-badge";
import { requireSession } from "../../../../_lib/session";
import { archiveRecordAction, deleteRecordAction, saveRecordAction } from "../../actions";
import { isKind, KIND_LABELS, type Kind } from "../../kinds";
import { RecordForm, type RecordFormValues } from "../../record-form";

type Props = { params: Promise<{ kind: string; id: string }>; searchParams: Promise<{ confirm?: string; error?: string }> };

/** The record as the form needs it, or nothing when it does not exist. */
function load(kind: Kind, id: string): { archived: boolean; values: RecordFormValues } | undefined {
  const stock = inventory();
  const empty = { threshold: "", items: [] };
  switch (kind) {
    case "components": {
      const c = stock.listComponents({ includeArchived: true }).find((r) => r.id === id);
      return c && { archived: c.archivedAt !== null, values: { name: c.name, threshold: c.lowStockThreshold === null ? "" : String(c.lowStockThreshold), items: [] } };
    }
    case "presets": {
      const p = stock.listPresets({ includeArchived: true }).find((r) => r.id === id);
      return p && { archived: p.archived, values: { name: p.name, threshold: "", items: p.items.map((i) => ({ componentId: i.componentId, quantity: String(i.quantity) })) } };
    }
    case "stores": {
      const s = stock.listStores({ includeArchived: true }).find((r) => r.id === id);
      return s && { archived: s.archivedAt !== null, values: { name: s.name, ...empty } };
    }
    case "sources": {
      const s = orders().listSources({ includeArchived: true }).find((r) => r.id === id);
      return s && { archived: s.archivedAt !== null, values: { name: s.name, ...empty } };
    }
  }
}

export default async function RecordPage({ params, searchParams }: Props) {
  await requireSession();
  const { kind, id } = await params;
  const { confirm, error } = await searchParams;
  if (!isKind(kind)) notFound();
  const record = load(kind, id);
  if (!record) notFound();

  const here = `/catalogs/${kind}/${id}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/catalogs?tab=${kind}`} className="text-sm text-brand-700 hover:underline">
          &lt; Довідники
        </Link>
        <h1 className="text-xl font-semibold">{KIND_LABELS[kind].singular}</h1>
        {record.archived ? <StatusBadge status="archived" /> : null}
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}

      {confirm === "delete" ? (
        <ConfirmPanel
          title="Видалити запис?"
          confirmLabel="Так, видалити"
          cancelLabel="Не видаляти"
          action={deleteRecordAction.bind(null, kind, id)}
          cancelHref={here}
        >
          {kind === "presets"
            ? `Пресет «${record.values.name}» буде видалено. Замовлення зберігають власну копію складу, тож вони не зміняться.`
            : `Запис «${record.values.name}» буде видалено. Якщо він уже використаний, видалення буде відхилене: його можна лише архівувати.`}
        </ConfirmPanel>
      ) : null}

      <Card>
        <RecordForm
          kind={kind}
          mode="edit"
          recordId={id}
          components={inventory().listComponents().map((c) => ({ value: c.id, label: c.name }))}
          defaults={record.values}
          action={saveRecordAction.bind(null, kind, id)}
        />
      </Card>

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
        {record.archived ? (
          <span />
        ) : (
          <form action={archiveRecordAction.bind(null, kind, id)}>
            <Button type="submit" variant="secondary">
              Архівувати
            </Button>
          </form>
        )}
        <Link
          href="?confirm=delete"
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-danger-700 px-4 text-sm font-medium text-danger-700 hover:bg-danger-50"
        >
          Видалити
        </Link>
      </div>
    </div>
  );
}
