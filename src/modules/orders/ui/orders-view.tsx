"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { formatMoney } from "@/shared/money";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { isFiltered, type ListFilters } from "../domain/list-filters";
import { type Column, COLUMNS, type OrderRow } from "./columns";
import { FilterBar } from "./filter-bar";

function toQuery({ search, status, paid, deleted }: ListFilters): string {
  const query = new URLSearchParams();
  if (search) query.set("q", search);
  if (status) query.set("status", status);
  if (paid) query.set("paid", paid);
  if (deleted) query.set("deleted", "1");
  return query.size ? `/orders?${query}` : "/orders";
}

export function OrdersView({ orders, debt, filters }: { orders: OrderRow[]; debt: string; filters: ListFilters }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // The inputs answer at once; the address and the rows follow.
  const [current, setCurrent] = useState(filters);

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
      <FilterBar
        filters={current}
        search={current.search ?? ""}
        onSearch={(search) => apply({ ...current, search })}
        onChange={(patch) => apply({ ...current, ...patch })}
      />
      {orders.length > 0 ? (
        <OrdersTable orders={orders} columns={COLUMNS} />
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

function OrdersTable({ orders, columns }: { orders: OrderRow[]; columns: Column[] }) {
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
                {column.render(order)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
