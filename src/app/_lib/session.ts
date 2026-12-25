import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "../../modules/auth/app";
import { SESSION_COOKIE, SESSION_COOKIE_MAX_AGE_SECONDS, sessionCookieOptions } from "./session-cookie";

export { SESSION_COOKIE };

export async function getSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

/**
 * The one check of the session for every page of the `(app)` group and every Server Action (ADR-0001):
 * actions are plain HTTP POSTs, so they cannot rely on closed pages. Without a valid session the visitor
 * is sent to the login page, with no data and no hint about accounts (AC-02).
 */
export async function requireSession(): Promise<{ accountId: string }> {
  const session = await auth().getSession(await getSessionToken());
  if (!session) redirect("/login");
  return session;
}

export async function setSessionCookie(token: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions(SESSION_COOKIE_MAX_AGE_SECONDS));
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, "", sessionCookieOptions(0));
}
