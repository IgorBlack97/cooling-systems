"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/shared/lib/validation";
import { formatMoney } from "@/shared/money";
import { Button, buttonVariants } from "@/shared/ui/button";
import { FormAlert } from "@/shared/ui/form-alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { useServerAction } from "@/shared/ui/use-server-action";
import { setOrderPaid } from "../actions/close-order";
import { setOrderStatus } from "../actions/update-order";
import { isFiltered, type ListFilters } from "../domain/list-filters";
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
      <div className="flex items-center justify-between">
        <p className="text-lg">
          Борг підряднику: <strong>{formatMoney(debt)} грн</strong>
        </p>
        {newOrder}
      </div>
      <div className="flex items-end justify-between gap-4">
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
        <OrdersTable
          orders={orders}
          columns={COLUMNS.filter((column) => !hidden.includes(column.key))}
          controls={controls}
        />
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
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>№</TableHead>
          {columns.map((column) => (
            <TableHead key={column.key} className={column.money ? "text-right" : undefined}>
              {column.label}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {orders.map((order) => (
          <TableRow key={order.id}>
            <TableCell>
              <Link href={`/orders/${order.id}`} className="font-medium underline underline-offset-4">
                {order.id}
              </Link>
            </TableCell>
            {columns.map((column) => (
              <TableCell key={column.key} className={column.money ? "text-right tabular-nums" : undefined}>
                {column.render(order, controls)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
