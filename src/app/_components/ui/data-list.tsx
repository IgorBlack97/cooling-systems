import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState, type EmptyStateProps } from "./empty-state";

export type Column<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  /** The main cell: the card title on narrow screens and the link text when rows are links. */
  primary?: boolean;
};

export type DataListProps<T> = {
  rows: readonly T[];
  rowKey: (row: T) => string;
  columns: Column<T>[];
  rowHref?: (row: T) => string;
  empty: EmptyStateProps;
};

const WRAP = "min-w-0 break-words";

/**
 * The same rows in two layouts: a table from 1 280 px, cards below it. Long names wrap, the page never
 * scrolls sideways. No rows → the empty state, not an empty table.
 */
export function DataList<T>({ rows, rowKey, columns, rowHref, empty }: DataListProps<T>) {
  if (rows.length === 0) return <EmptyState {...empty} />;
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const rest = columns.filter((c) => c !== primary);
  const cell = (row: T, column: Column<T>) => {
    const content = column.render(row);
    return rowHref && column === primary ? (
      <Link href={rowHref(row)} className="font-medium text-brand-700 hover:underline">
        {content}
      </Link>
    ) : (
      content
    );
  };

  return (
    <>
      <div data-layout="table" className="hidden overflow-hidden rounded-lg border border-line bg-surface xl:block">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-canvas text-xs uppercase text-muted">
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" className="px-4 py-2 font-medium">
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((c) => (
                  <td key={c.key} className={`px-4 py-3 align-top ${WRAP}`}>
                    {cell(row, c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul data-layout="cards" className="flex flex-col gap-3 xl:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)} className="rounded-lg border border-line bg-surface p-4">
            <p className={`text-base ${WRAP}`}>{cell(row, primary)}</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {rest.map((c) => (
                <div key={c.key} className="contents">
                  <dt className="text-muted">{c.header}</dt>
                  <dd className={WRAP}>{c.render(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
