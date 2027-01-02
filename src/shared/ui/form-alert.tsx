"use client";

import { Alert, AlertDescription } from "@/shared/ui/alert";
import type { Fault } from "@/shared/ui/use-server-action";

// Why a save did not happen: the action refused it, or it failed altogether.
export function FormAlert({ message, fault }: { message?: string | null; fault?: Fault | false | null }) {
  if (!message && !fault) return null;

  return (
    <Alert variant="destructive">
      <AlertDescription>
        {fault === "session" ? (
          // In a new tab, so what was typed here stays and can be saved after signing in.
          <>
            Сесія завершилась.{" "}
            <a href="/login" target="_blank">
              Увійдіть знову
            </a>{" "}
            в новій вкладці, поверніться сюди й повторіть дію.
          </>
        ) : fault ? (
          "Не вдалося зв'язатися з базою. Перевірте, що Docker запущений."
        ) : (
          message
        )}
      </AlertDescription>
    </Alert>
  );
}
