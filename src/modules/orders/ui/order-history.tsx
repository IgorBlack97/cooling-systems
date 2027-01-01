import { HistoryEntry } from "@/shared/ui/history-entry";
import { changeText, eventTitle, type OrderEvent } from "../domain/history";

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
          <HistoryEntry
            key={event.id}
            title={eventTitle(event)}
            actor={event.actor}
            createdAt={event.createdAt}
            changes={event.kind === "edited" ? event.changes.map(changeText) : []}
          />
        ))}
      </ol>
    </section>
  );
}
