import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth, SESSION_TTL_MS } from "../../modules/auth/app";

/** `__Host-` pins the cookie to this host: it needs Secure, Path=/ and no Domain (ADR-0003). */
export const SESSION_COOKIE = "__Host-session";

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
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
