"use client";

import { Alert } from "./ui/alert";
import { Button } from "./ui/button";

/** The read failed (sad §8): a general text with a retry, never the technical error. */
export function DashboardError({ retry }: { retry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <Alert variant="error">Не вдалося завантажити дані</Alert>
      <Button variant="secondary" onClick={retry}>
        Спробувати ще
      </Button>
    </div>
  );
}
