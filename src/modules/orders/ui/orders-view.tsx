"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/shared/lib/validation";
import { formatMoney } from "@/shared/money";
import { Button, buttonVariants } from "@/shared/ui/button";
import { FormAlert } from "@/shared/ui/form-alert";
import { RecordCell, RecordRow, RecordTable } from "@/shared/ui/record-table";
import { ToneLegend } from "@/shared/ui/tone";
import { useServerAction } from "@/shared/ui/use-server-action";
import { setOrderPaid } from "../actions/close-order";
import { setOrderStatus } from "../actions/update-order";
import { isFiltered, type ListFilters } from "../domain/list-filters";
import { STATUS_LABELS } from "../domain/order";
import { type OrderTone, orderTone } from "../domain/tone";
import { useHiddenColumns } from "./column-choice";
import { type Column, COLUMNS, type OrderRow, type RowControls } from "./columns";
import { ColumnsDialog } from "./columns-dialog";
import { FilterBar } from "./filter-bar";

function toQuery({ search, status, paid, deleted }: ListFilters): string {
  const query = new URLSearchParams();
  if (search) query.set("q", search);
  if (status) query.set("status", status);
  if (paid) query.set("paid", paid);
  if (deleted) query.set("deleted", "1");
  return query.size ? `/orders?${query}` : "/orders";
}

const LEGEND = [
  { tone: "waiting", label: STATUS_LABELS.in_progress },
  { tone: "done", label: STATUS_LABELS.done },
  { tone: "paid", label: "Виконане й виплачене" },
] satisfies { tone: OrderTone; label: string }[];

const COLUMN_KEYS = COLUMNS.map((column) => column.key);

export function OrdersView({ orders, debt, filters }: { orders: OrderRow[]; debt: string; filters: ListFilters }) {
  const router = useRouter();
  const [navigating, startTransition] = useTransition();
  // The inputs answer at once; the address and the rows follow.
  const [current, setCurrent] = useState(filters);
  // Next keeps this state when only the address changes, as after a click in the navigation.
  if (!navigating && toQuery(filters) !== toQuery({ ...current, search: current.search?.trim() })) {
    setCurrent(filters);
  }

  const { hidden, setHidden } = useHiddenColumns(COLUMN_KEYS);
  const [refusal, setRefusal] = useState<string | null>(null);
  const { pending, fault, run } = useServerAction();

  function change(order: OrderRow, action: () => Promise<ActionResult>) {
    setRefusal(null);
    run(async () => {
      const result = await action();
      if (!result.ok) setRefusal(`Замовлення №${order.id}: ${result.message}`);
    });
  }

  const controls: RowControls = {
    busy: pending,
    setStatus: (order, status) => change(order, () => setOrderStatus(order.id, status)),
    setPaid: (order, paid) => change(order, () => setOrderPaid(order.id, paid)),
  };

  function apply(next: ListFilters) {
    setCurrent(next);
    startTransition(() => router.replace(toQuery({ ...next, search: next.search?.trim() })));
  }

  const newOrder = (
    <Link href="/orders/new" className={buttonVariants()}>
      Нове замовлення
    </Link>
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <p className="text-lg">
          Борг підряднику: <strong className="tabular-nums">{formatMoney(debt)} грн</strong>
        </p>
        {newOrder}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border bg-card p-4">
        <FilterBar
          filters={current}
          search={current.search ?? ""}
          onSearch={(search) => apply({ ...current, search })}
          onChange={(patch) => apply({ ...current, ...patch })}
        />
        <ColumnsDialog columns={COLUMNS} hidden={hidden} onChange={setHidden} />
      </div>
      <FormAlert message={refusal} fault={fault} />
      {orders.length > 0 ? (
        <>
          <ToneLegend label="Кольори замовлень" items={LEGEND} />
          <OrdersTable
            orders={orders}
            columns={COLUMNS.filter((column) => !hidden.includes(column.key))}
            controls={controls}
          />
        </>
      ) : isFiltered(filters) ? (
        <div className="flex flex-col items-start gap-3">
          <p>Нічого не знайдено.</p>
          <Button variant="outline" onClick={() => apply({})}>
            Скинути
          </Button>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p>Замовлень ще немає.</p>
          {newOrder}
        </div>
      )}
    </>
  );
}

function OrdersTable({
  orders,
  columns,
  controls,
}: {
  orders: OrderRow[];
  columns: Column[];
  controls: RowControls;
}) {
  const router = useRouter();

  function open(id: number, newTab: boolean) {
    if (newTab) window.open(`/orders/${id}`, "_blank", "noopener");
    else router.push(`/orders/${id}`);
  }

  return (
    <RecordTable
      columns={[{ key: "id", label: "№" }, ...columns.map(({ key, label, money }) => ({ key, label, numeric: money }))]}
    >
      {orders.map((order) => (
        <RecordRow key={order.id} tone={orderTone(order)} onOpen={(newTab) => open(order.id, newTab)}>
          <RecordCell label="№" title>
            <Link href={`/orders/${order.id}`} className="underline-offset-4 hover:underline">
              {order.id}
            </Link>
          </RecordCell>
          {columns.map((column) => {
            const content = column.render(order, controls);
            return (
              <RecordCell
                key={column.key}
                label={column.label}
                numeric={column.money}
                controls={column.controls}
                empty={content === "—"}
                className={column.className}
              >
                {content}
              </RecordCell>
            );
          })}
        </RecordRow>
      ))}
    </RecordTable>
  );
}
