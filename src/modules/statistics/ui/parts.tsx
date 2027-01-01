import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/shared/ui/table";

export function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}

export function Tiles({ items }: { items: { label: string; value: string; note?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {items.map(({ label, value, note }) => (
        <div key={label} className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-3 md:p-4">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-lg font-semibold wrap-anywhere md:text-xl">{value}</dd>
          {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

type Row = { key: string | number; label: ReactNode; cells: ReactNode[] };

// The first column stays in sight while the numbers scroll sideways.
const FIRST = "sticky left-0 z-10 bg-card px-3 font-medium";

export function StatTable({ columns, rows, footer }: { columns: ReactNode[]; rows: Row[]; footer?: Row }) {
  const cells = ({ label, cells }: Row) => (
    <>
      <TableHead scope="row" className={FIRST}>
        {label}
      </TableHead>
      {cells.map((cell, index) => (
        <TableCell key={index} className="px-3 text-right tabular-nums">
          {cell}
        </TableCell>
      ))}
    </>
  );

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((label, index) => (
              <TableHead key={index} className={cn("px-3 text-xs text-muted-foreground", index ? "text-right" : FIRST)}>
                {label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.key}>{cells(row)}</TableRow>
          ))}
        </TableBody>
        {footer && (
          <TableFooter className="bg-transparent font-semibold">
            <TableRow>{cells(footer)}</TableRow>
          </TableFooter>
        )}
      </Table>
    </div>
  );
}
