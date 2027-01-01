"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { HistoryEntry } from "@/shared/ui/history-entry";
import { readBatchHistory } from "../actions/batch-actions";
import { batchChangeText, type BatchEvent, batchEventTitle } from "../domain/history";

export function BatchHistory({ batchId }: { batchId: number }) {
  const [events, setEvents] = useState<BatchEvent[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let open = true;
    readBatchHistory(batchId).then(
      (read) => open && setEvents(read),
      () => open && setFailed(true),
    );
    return () => {
      open = false;
    };
  }, [batchId]);

  return (
    // Beside the form a long history scrolls within its height; below the form it just continues.
    <section aria-labelledby="batch-history" className="relative border-t pt-4 pb-4 md:border-t-0 md:border-l md:pt-0">
      <div className="flex flex-col gap-3 md:absolute md:inset-0 md:overflow-y-auto md:pl-6">
        <h3 id="batch-history" className="font-medium">
          Історія
        </h3>
        {!events && (
          <p role="status" className="text-muted-foreground">
            {failed ? "Не вдалося завантажити історію." : "Завантаження…"}
          </p>
        )}
        {events && (
          <ol className="flex flex-col gap-4">
            {events.map((event) => (
              <HistoryEntry
                key={event.id}
                title={batchEventTitle(event)}
                actor={event.actor}
                createdAt={event.createdAt}
                changes={event.changes.map(batchChangeText)}
              >
                {event.orderId !== null && (
                  <Link href={`/orders/${event.orderId}`} className="self-start underline underline-offset-3">
                    Замовлення №{event.orderId}
                  </Link>
                )}
              </HistoryEntry>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
