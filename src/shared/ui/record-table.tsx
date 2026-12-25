"use client";

import type { MouseEvent, ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { type Tone, toneClass } from "@/shared/ui/tone";

// A list of records: a table on a wide screen, a column of cards on a narrow one.
export function RecordTable({
  columns,
  children,
}: {
  columns: { key: string; label: string; numeric?: boolean }[];
  children: ReactNode;
}) {
  return (
    <div className="md:overflow-hidden md:rounded-xl md:border md:bg-card">
      <Table className="max-md:block">
        <TableHeader className="max-md:hidden">
          <TableRow className="border-l-4 border-l-muted bg-muted hover:bg-muted">
            {columns.map(({ key, label, numeric }) => (
              <TableHead key={key} className={cn("px-2.5 text-xs text-muted-foreground", numeric && "text-right")}>
                {label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody className="max-md:flex max-md:flex-col max-md:gap-3">{children}</TableBody>
      </Table>
    </div>
  );
}

// For the cell with the buttons of a row; in a card they share its full width.
export const ACTIONS_CELL =
  "text-right max-md:col-span-6 max-md:flex-row max-md:gap-2 max-md:pt-1 max-md:*:flex-1 max-md:*:border-foreground/15 max-md:*:bg-card";

// The whole row opens the record. The row keeps its own link or button for the keyboard.
export function RecordRow({
  tone = null,
  onOpen,
  children,
}: {
  tone?: Tone | null;
  onOpen: (newTab: boolean) => void;
  children: ReactNode;
}) {
  function open(event: MouseEvent<HTMLTableRowElement>) {
    const target = event.target as Element;
    // A list opened from the row lives outside it, but React still reports its clicks here.
    if (!event.currentTarget.contains(target)) return;
    if (target.closest("a, button, input, label, [data-controls]")) return;
    // The end of selecting text, for example to copy a TTN, is not a click.
    if (window.getSelection()?.isCollapsed === false) return;
    onOpen(event.metaKey || event.ctrlKey);
  }

  return (
    <TableRow
      onClick={open}
      className={cn(
        "cursor-pointer border-b-foreground/10",
        toneClass(tone, { hover: true }),
        "max-md:grid max-md:grid-cols-6 max-md:gap-x-3 max-md:gap-y-2.5 max-md:rounded-xl max-md:border-b-0 max-md:p-3.5 max-md:shadow-xs",
      )}
    >
      {children}
    </TableRow>
  );
}

export function RecordCell({
  label,
  title,
  numeric,
  empty,
  controls,
  className,
  children,
}: {
  // Shown above the value in a card.
  label?: string;
  title?: boolean;
  numeric?: boolean;
  // Left out of a card.
  empty?: boolean;
  // Holds switches or buttons: a near miss must not open the record.
  controls?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <TableCell
      data-label={label}
      data-controls={controls ? "" : undefined}
      className={cn(
        "px-2.5 py-2.5 max-md:col-span-3 max-md:flex max-md:min-w-0 max-md:flex-col max-md:items-start max-md:gap-0.5 max-md:p-0 max-md:whitespace-normal max-md:wrap-anywhere",
        label && "max-md:before:text-xs max-md:before:font-normal max-md:before:text-foreground/65 max-md:before:content-[attr(data-label)]",
        title && "font-semibold max-md:text-base",
        numeric && "text-right tabular-nums max-md:col-span-2",
        empty && "max-md:hidden",
        controls && "cursor-default",
        className,
      )}
    >
      {children}
    </TableCell>
  );
}
