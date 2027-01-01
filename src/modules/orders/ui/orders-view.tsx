"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { ActionResult } from "@/shared/lib/validation";
import { formatMoney } from "@/shared/money";
import { Button } from "@/shared/ui/button";
import { FormAlert } from "@/shared/ui/form-alert";
import { RecordCell, RecordRow, RecordTable } from "@/shared/ui/record-table";
import { notify } from "@/shared/ui/toast";
import { useServerAction } from "@/shared/ui/use-server-action";
import { setOrderPaid } from "../actions/close-order";
import { setOrderStatus } from "../actions/update-order";
import type { Debt } from "../data/list";
import { isFiltered, listAddress, type ListFilters } from "../domain/list-filters";
import { type OrderTone, orderTone } from "../domain/tone";
import { useHiddenColumns } from "./column-choice";
import { type Column, COLUMNS, type OrderRow, type RowControls } from "./columns";
import { ColumnsDialog } from "./columns-dialog";
import { FilterBar } from "./filter-bar";
import { rememberListAddress } from "./list-address";
import { ToneFilter } from "./tone-filter";

const COLUMN_KEYS = COLUMNS.map((column) => column.key);

export function OrdersView({
  orders,
  debt,
  toneCounts,
  filters,
}: {
  orders: OrderRow[];
  debt: Debt;
  toneCounts: Record<OrderTone, number>;
  filters: ListFilters;
}) {
  const router = useRouter();
  const [navigating, startTransition] = useTransition();
  // The inputs answer at once; the address and the rows follow.
  const [current, setCurrent] = useState(filters);
  // Next keeps this state when only the address changes, as after a click in the navigation.
  if (!navigating && listAddress(filters) !== listAddress({ ...current, search: current.search?.trim() })) {
    setCurrent(filters);
  }

  const address = listAddress(filters);
  useEffect(() => rememberListAddress(address), [address]);

  const { hidden, setHidden } = useHiddenColumns(COLUMN_KEYS);
  const [refusal, setRefusal] = useState<string | null>(null);
  const { pending, fault, run } = useServerAction();

  function change(order: OrderRow, action: () => Promise<ActionResult>) {
    setRefusal(null);
    run(async () => {
      const result = await action();
      if (!result.ok) return setRefusal(`Замовлення №${order.id}: ${result.message}`);
      notify("Збережено");
    });
  }

  const controls: RowControls = {
    busy: pending,
    setStatus: (order, status) => change(order, () => setOrderStatus(order.id, status)),
    setPaid: (order, paid) => change(order, () => setOrderPaid(order.id, paid)),
  };

  function apply(next: ListFilters) {
    setCurrent(next);
    startTransition(() => router.replace(listAddress({ ...next, search: next.search?.trim() })));
  }

  return (
    <>
      <section
        aria-labelledby="debt"
        className="flex flex-col rounded-xl border bg-card p-4 max-md:pb-1 md:flex-row md:items-center md:gap-x-8"
      >
        <h2 id="debt" className="font-semibold max-md:pb-2 md:text-lg">
          Борг підряднику
        </h2>
        <DebtButton
          label="Активний"
          amount={debt.active}
          hint="за виконані замовлення"
          title="Показати виконані невиплачені"
          onClick={() => apply({ status: "done", paid: "unpaid" })}
        />
        <DebtButton
          label="В очікуванні"
          amount={debt.expected}
          hint="за прийняті й відправлені"
          title="Показати прийняті й відправлені невиплачені"
          onClick={() => apply({ status: "in_work", paid: "unpaid" })}
        />
      </section>
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border bg-card p-4">
        <FilterBar
          filters={current}
          search={current.search ?? ""}
          onSearch={(search) => apply({ ...current, search })}
          onChange={(patch) => apply({ ...current, ...patch })}
        />
        <ColumnsDialog columns={COLUMNS} hidden={hidden} onChange={setHidden} />
      </div>
      {(orders.length > 0 || isFiltered(filters)) && (
        <ToneFilter counts={toneCounts} filters={current} onChange={(patch) => apply({ ...current, ...patch })} />
      )}
      <FormAlert message={refusal} fault={fault} />
      {orders.length > 0 ? (
        <OrdersTable
          orders={orders}
          columns={COLUMNS.filter((column) => !hidden.includes(column.key))}
          controls={controls}
          address={address}
        />
      ) : isFiltered(filters) ? (
        <div className="flex flex-col items-start gap-3">
          <p>Нічого не знайдено.</p>
          <Button variant="outline" onClick={() => apply({})}>
            Скинути
          </Button>
        </div>
      ) : (
        <p>Замовлень ще немає.</p>
      )}
    </>
  );
}

// On a narrow screen a row of its own: the name on the left, the sum on the right.
function DebtButton({
  label,
  amount,
  hint,
  title,
  onClick,
}: {
  label: string;
  amount: string;
  hint: string;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="grid cursor-pointer grid-cols-[1fr_auto] items-baseline gap-x-2 rounded-md text-left underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 max-md:rounded-none max-md:border-t max-md:py-3 md:grid-cols-[auto_auto]"
    >
      <span>{label}:</span>{" "}
      <strong className="text-lg tabular-nums">{formatMoney(amount)} грн</strong>{" "}
      <span className="col-span-2 text-xs text-muted-foreground">{hint}</span>
    </button>
  );
}

function OrdersTable({
  orders,
  columns,
  controls,
  address,
}: {
  orders: OrderRow[];
  columns: Column[];
  controls: RowControls;
  address: string;
}) {
  const router = useRouter();

  function open(id: number, newTab: boolean) {
    if (newTab) window.open(`/orders/${id}`, "_blank", "noopener");
    else router.push(`/orders/${id}`);
  }

  return (
    <RecordTable
      scrollKey={address}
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
