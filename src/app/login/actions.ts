"use server";

import { redirect } from "next/navigation";
import { auth } from "../../modules/auth/app";
import { AppError } from "../../shared/errors";
import { setSessionCookie } from "../_lib/session";

export type LoginState = { error?: string; locked?: boolean };

/** Wrong password and unknown login are indistinguishable; a lockout reads the same for every login (AC-03). */
export async function loginAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const login = String(formData.get("login") ?? "");
  const password = String(formData.get("password") ?? "");
  try {
    const { token } = await auth().login({ login, password });
    await setSessionCookie(token);
  } catch (error) {
    if (error instanceof AppError) {
      return { error: error.message, ...(error.code === "auth.locked" && { locked: true }) };
    }
    throw error;
  }
  redirect("/");
}
