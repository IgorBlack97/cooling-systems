import { formatTtn } from "@/shared/lib/carrier";
import { cn } from "@/shared/lib/utils";

// A parcel number that leads to the page with its history, when there is one.
export function TrackingNumber({ ttn, url, className }: { ttn: string; url: string | null; className?: string }) {
  if (!url) return <span className={cn("whitespace-nowrap", className)}>{formatTtn(ttn)}</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("whitespace-nowrap underline underline-offset-4", className)}
    >
      {formatTtn(ttn)}
    </a>
  );
}
