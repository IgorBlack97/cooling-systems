export type BadgeStatus =
  | "unpaid"
  | "paid"
  | "not_shipped"
  | "shipped"
  | "received"
  | "not_given"
  | "given"
  | "cancelled"
  | "archived"
  | "exhausted";

type Tone = "neutral" | "good" | "warn" | "bad";

const BADGES: Record<BadgeStatus, { label: string; tone: Tone }> = {
  unpaid: { label: "не оплачено", tone: "warn" },
  paid: { label: "оплачено", tone: "good" },
  not_shipped: { label: "не відправлено", tone: "neutral" },
  shipped: { label: "відправлено", tone: "warn" },
  received: { label: "отримано", tone: "good" },
  not_given: { label: "не віддано", tone: "warn" },
  given: { label: "віддано", tone: "good" },
  cancelled: { label: "скасовано", tone: "bad" },
  archived: { label: "архів", tone: "neutral" },
  exhausted: { label: "вичерпана", tone: "neutral" },
};

const TONES: Record<Tone, string> = {
  neutral: "bg-canvas text-muted ring-line",
  good: "bg-success-50 text-success-700 ring-success-700/30",
  warn: "bg-warning-50 text-warning-700 ring-warning-700/30",
  bad: "bg-danger-50 text-danger-700 ring-danger-700/30",
};

/** Status of payment, delivery, payout, cancellation, archive or an exhausted batch. The text is always shown: colour is never the only sign. */
export function StatusBadge({ status }: { status: BadgeStatus }) {
  const { label, tone } = BADGES[status];
  return (
    <span data-status={status} className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}>
      {label}
    </span>
  );
}
