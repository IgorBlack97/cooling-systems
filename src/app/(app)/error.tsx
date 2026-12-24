"use client";

import { DashboardError } from "../_components/dashboard-error";

export default function ErrorBoundary({ reset }: { error: Error; reset: () => void }) {
  return <DashboardError retry={reset} />;
}
