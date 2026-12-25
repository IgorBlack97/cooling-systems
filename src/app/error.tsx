"use client";

import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";

// Server actions report refusals in their result, so anything that lands here is a fault.
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="flex flex-col items-start gap-4 p-4 md:p-8">
      <Alert variant="destructive">
        <AlertDescription>Не вдалося зв&apos;язатися з базою. Перевірте, що Docker запущений.</AlertDescription>
      </Alert>
      <Button onClick={retry}>Спробувати ще раз</Button>
    </main>
  );
}
