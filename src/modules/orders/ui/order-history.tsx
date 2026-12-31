import { changeText, eventTitle, type OrderEvent } from "../domain/history";

const dateTime = new Intl.DateTimeFormat("uk-UA", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

// Rendered on the server, so the time is in the zone of the computer the CRM runs on.
export function OrderHistory({ events }: { events: OrderEvent[] }) {
  return (
    <section
      aria-labelledby="order-history"
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 md:p-6 lg:min-h-40 lg:overflow-y-auto"
    >
      <h2 id="order-history" className="text-lg font-semibold">
        Історія змін
      </h2>
      <ol className="flex flex-col gap-4 text-sm">
        {events.map((event) => (
          <li key={event.id} className="flex flex-col gap-1 border-l-2 pl-3">
            <span className="font-medium">{eventTitle(event)}</span>
            {event.kind === "edited" && (
              <ul className="flex flex-col gap-1">
                {event.changes.map((change, index) => {
                  const { label, from, to } = changeText(change);
                  return (
                    <li key={index} className="line-clamp-4 break-words">
                      {label}: {from} → {to}
                    </li>
                  );
                })}
              </ul>
            )}
            <span className="break-words text-muted-foreground">
              {event.actor && `${event.actor} · `}
              <time dateTime={event.createdAt.toISOString()}>{dateTime.format(event.createdAt)}</time>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
