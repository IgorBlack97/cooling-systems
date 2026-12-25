"use client";

import { Alert, AlertDescription } from "@/shared/ui/alert";
import { FAULT_MESSAGE } from "@/shared/ui/use-server-action";

// Why a save did not happen: the action refused it, or it failed altogether.
export function FormAlert({ message, fault }: { message?: string | null; fault?: boolean }) {
  const text = fault ? FAULT_MESSAGE : message;
  if (!text) return null;

  return (
    <Alert variant="destructive">
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  );
}
