import Link from "next/link";
import { notFound } from "next/navigation";
import { inventory } from "../../../../../modules/inventory/app";
import { Card } from "../../../../_components/ui/card";
import { requireSession } from "../../../../_lib/session";
import { saveRecordAction } from "../../actions";
import { isKind, KIND_LABELS } from "../../kinds";
import { RecordForm } from "../../record-form";

export default async function NewRecordPage({ params }: { params: Promise<{ kind: string }> }) {
  await requireSession();
  const { kind } = await params;
  if (!isKind(kind)) notFound();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Link href={`/catalogs?tab=${kind}`} className="text-sm text-brand-700 hover:underline">
          &lt; Довідники
        </Link>
        <h1 className="text-xl font-semibold">{KIND_LABELS[kind].singular}</h1>
      </div>
      <Card>
        <RecordForm
          kind={kind}
          mode="create"
          components={inventory().listComponents().map((c) => ({ value: c.id, label: c.name }))}
          defaults={{ name: "", threshold: "", items: [] }}
          action={saveRecordAction.bind(null, kind, null)}
        />
      </Card>
    </div>
  );
}
