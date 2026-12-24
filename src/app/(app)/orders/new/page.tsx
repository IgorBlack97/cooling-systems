import Link from "next/link";
import { inventory } from "../../../../modules/inventory/app";
import { orders } from "../../../../modules/orders/app";
import { requireSession } from "../../../_lib/session";
import { OrderForm } from "./order-form";

type Props = { searchParams: Promise<{ preset?: string }> };

export default async function NewOrderPage({ searchParams }: Props) {
  await requireSession();
  const { preset = "" } = await searchParams;
  const stock = inventory();
  const storeNames = new Map(stock.listStores({ includeArchived: true }).map((s) => [s.id, s.name]));

  const batches = Object.fromEntries(
    stock.getStock().components.map((c) => [
      c.componentId,
      c.batches
        .filter((b) => b.remaining > 0)
        .map((b) => ({ id: b.id, purchaseDate: b.purchaseDate, storeName: (b.storeId && storeNames.get(b.storeId)) || "", remaining: b.remaining, unitPriceKop: b.unitPriceKop })),
    ]),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Link href="/orders" className="text-sm text-brand-700 hover:underline">
          &lt; Замовлення
        </Link>
        <h1 className="text-xl font-semibold">Нове замовлення</h1>
      </div>
      <OrderForm
        components={stock.listComponents().map((c) => ({ id: c.id, name: c.name }))}
        presets={stock.listPresets().map((p) => ({ id: p.id, name: p.name, items: p.items.map((i) => ({ componentId: i.componentId, quantity: i.quantity })) }))}
        sources={orders().listSources().map((s) => ({ id: s.id, name: s.name }))}
        batches={batches}
        initialPresetId={preset}
      />
    </div>
  );
}
