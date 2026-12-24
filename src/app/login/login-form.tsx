"use client";

import { useActionState } from "react";
import { Alert } from "../_components/ui/alert";
import { Button } from "../_components/ui/button";
import { TextField } from "../_components/ui/text-field";
import { loginAction, type LoginState } from "./actions";

/** SCR-01: default, loading (the button is pending), error and blocked (one general text, no hint what was wrong). */
export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error ? <Alert variant="error">{state.error}</Alert> : null}
      <TextField name="login" label="Логін" autoComplete="username" autoCapitalize="none" required />
      <TextField name="password" label="Пароль" type="password" autoComplete="current-password" required />
      <Button type="submit" pending={pending} pendingLabel="Входжу…" className="w-full">
        Увійти
      </Button>
    </form>
  );
}
