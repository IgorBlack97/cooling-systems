/** A loading placeholder for read screens; announced politely, the blocks themselves are hidden from assistive tech. */
export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">Завантаження…</span>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} aria-hidden="true" className="h-5 animate-pulse rounded bg-line/60" />
      ))}
    </div>
  );
}
