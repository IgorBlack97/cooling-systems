import Link from "next/link";
import { notFound } from "next/navigation";
import { inventory } from "../../../../../modules/inventory/app";
import { BatchForm } from "../../../../_components/batch-form";
import { Alert } from "../../../../_components/ui/alert";
import { Card } from "../../../../_components/ui/card";
import { ConfirmPanel } from "../../../../_components/ui/confirm-panel";
import { activeOrCurrent } from "../../../../_lib/archived-options";
import { requireSession } from "../../../../_lib/session";
import { deleteBatchAction, updateBatchAction } from "../../actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ confirm?: string; error?: string }> };

export default async function BatchPage({ params, searchParams }: Props) {
  await requireSession();
  const { id } = await params;
  const { confirm, error } = await searchParams;
  const api = inventory();
  const found = api
    .getStock()
    .components.flatMap((c) => c.batches.map((b) => ({ batch: b, component: c })))
    .find((entry) => entry.batch.id === id);
  if (!found) notFound();
  const { batch, component } = found;

  const form = (
    <BatchForm
      mode="edit"
      batchId={id}
      used={batch.used}
      components={[{ value: component.componentId, label: component.name }]}
      stores={activeOrCurrent(api.listStores({ includeArchived: true }), batch.storeId ? [batch.storeId] : []).map((s) => ({ value: s.id, label: s.name }))}
      defaults={{
        componentId: component.componentId,
        quantity: String(batch.initialQuantity),
        unitPrice: `${Math.trunc(batch.unitPriceKop / 100)},${String(batch.unitPriceKop % 100).padStart(2, "0")}`,
        purchaseDate: batch.purchaseDate,
        storeId: batch.storeId ?? "",
      }}
      action={updateBatchAction.bind(null, id)}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Link href="/stock" className="text-sm text-brand-700 hover:underline">
          &lt; Склад
        </Link>
        <h1 className="text-xl font-semibold">Партія</h1>
      </div>
      {error ? <Alert variant="error">{error}</Alert> : null}
      {confirm === "delete" && !batch.used ? (
        <ConfirmPanel
          title="Видалити партію?"
          confirmLabel="Видалити партію"
          cancelLabel="Не видаляти"
          action={deleteBatchAction.bind(null, id)}
          cancelHref={`/stock/batches/${id}`}
        >
          Партію «{component.name}» від {batch.purchaseDate} буде видалено разом із залишком {batch.remaining}.
        </ConfirmPanel>
      ) : (
        <Card>{form}</Card>
      )}
    </div>
  );
}
