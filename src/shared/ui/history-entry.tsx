import type { ReactNode } from "react";

const dateTime = new Intl.DateTimeFormat("uk-UA", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

// One event of a history: what was done, its details, who did it and when.
// The time is in the zone of the computer that renders it.
export function HistoryEntry({
  title,
  actor,
  createdAt,
  changes = [],
  children,
}: {
  title: string;
  actor: string | null;
  createdAt: Date;
  changes?: { label: string; from: string; to: string }[];
  children?: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-1 border-l-2 pl-3">
      <span className="font-medium">{title}</span>
      {children}
      {changes.length > 0 && (
        <ul className="flex flex-col gap-1">
          {changes.map(({ label, from, to }, index) => (
            <li key={index} className="line-clamp-4 break-words">
              {label}: {from} → {to}
            </li>
          ))}
        </ul>
      )}
      <span className="break-words text-muted-foreground">
        {actor && `${actor} · `}
        <time dateTime={createdAt.toISOString()}>{dateTime.format(createdAt)}</time>
      </span>
    </li>
  );
}
