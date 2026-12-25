import { listBatches, StockView } from "@/modules/inventory";

// Reads the database on every request; the build runs without one.
export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  return (
    <main className="flex flex-col gap-6 p-4 md:p-8">
      <h1 className="text-2xl font-semibold">Склад</h1>
      <StockView batches={await listBatches()} />
    </main>
  );
}
