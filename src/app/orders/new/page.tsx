import { getOrderParts, listBatches } from "@/modules/inventory";
import { duplicateValues, getOrder, newOrderValues, OrderForm, partOptions } from "@/modules/orders";
import { listPresets } from "@/modules/presets";
import { getSettings } from "@/modules/settings";

// Reads the database on every request; the build runs without one.
export const dynamic = "force-dynamic";

export default async function NewOrderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { from } = await searchParams;
  // The order being duplicated.
  const source = typeof from === "string" && /^\d{1,15}$/.test(from) ? await getOrder(Number(from)) : null;
  const [settings, batches, presets, held] = await Promise.all([
    getSettings(),
    listBatches(),
    listPresets(),
    source ? getOrderParts(source.id) : [],
  ]);
  const options = partOptions(batches, []);
  const { values, missing } = source
    ? duplicateValues(source, held, options, settings)
    : { values: newOrderValues(settings), missing: [] };

  return (
    <main className="p-4 md:p-8">
      <OrderForm key={source?.id} initial={values} missing={missing} options={options} presets={presets} />
    </main>
  );
}
