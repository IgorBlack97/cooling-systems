import Link from "next/link";
import { inventory } from "../../../../../modules/inventory/app";
import { BatchForm } from "../../../../_components/batch-form";
import { Card } from "../../../../_components/ui/card";
import { todayKyiv } from "../../../../_lib/format";
import { requireSession } from "../../../../_lib/session";
import { addBatchAction } from "../../actions";

export default async function NewBatchPage() {
  await requireSession();
  const api = inventory();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Link href="/stock" className="text-sm text-brand-700 hover:underline">
          &lt; Склад
        </Link>
        <h1 className="text-xl font-semibold">Партія</h1>
      </div>
      <Card>
        <BatchForm
          mode="create"
          components={api.listComponents().map((c) => ({ value: c.id, label: c.name }))}
          stores={api.listStores().map((s) => ({ value: s.id, label: s.name }))}
          defaults={{ componentId: "", quantity: "", unitPrice: "", purchaseDate: todayKyiv(), storeId: "" }}
          action={addBatchAction}
        />
      </Card>
    </div>
  );
}
