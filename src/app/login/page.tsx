import { Fan } from "lucide-react";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { Field, FieldLabel } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";

const ERRORS = new Map([
  ["wrong", "Неправильний логін або пароль."],
  ["limit", "Забагато спроб. Спробуйте через 15 хвилин."],
]);

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = error && ERRORS.get(error);

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-4">
      <h1 className="flex items-center gap-2.5 text-2xl font-semibold">
        <Fan aria-hidden className="size-7 text-primary" />
        cooling-crm
      </h1>
      {/* A plain form: it works before the scripts load, and browsers offer to save the password. */}
      <form action="/api/login" method="post" className="flex flex-col gap-4 rounded-xl border bg-card p-4 md:p-6">
        {message && (
          <Alert variant="destructive">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        <Field>
          <FieldLabel htmlFor="login">Логін</FieldLabel>
          <Input id="login" name="login" required autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Пароль</FieldLabel>
          <Input id="password" name="password" type="password" required autoComplete="current-password" />
        </Field>
        <Button type="submit">Увійти</Button>
      </form>
    </main>
  );
}
