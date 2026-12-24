import type { ReactNode } from "react";

export type AlertVariant = "error" | "info" | "success" | "warning";

const STYLES: Record<AlertVariant, string> = {
  error: "border-danger-700 bg-danger-50 text-danger-700",
  info: "border-info-700 bg-info-50 text-info-700",
  success: "border-success-700 bg-success-50 text-success-700",
  warning: "border-warning-700 bg-warning-50 text-warning-700",
};

/** A message block; errors are announced at once (role=alert), the rest politely (role=status). */
export function Alert({ variant, children }: { variant: AlertVariant; children: ReactNode }) {
  return (
    <div
      data-variant={variant}
      role={variant === "error" ? "alert" : "status"}
      className={`rounded-md border-l-4 px-4 py-3 text-sm ${STYLES[variant]}`}
    >
      {children}
    </div>
  );
}
