/** `__Host-` pins the cookie to this host: it needs Secure, Path=/ and no Domain (ADR-0003). */
export const SESSION_COOKIE = "__Host-session";

/** 30 days from the last activity (ADR-0003); equals the session lifetime of the auth module. */
export const SESSION_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

/**
 * The attributes of the session cookie. The same ones are used to set, renew and expire it: a browser drops a
 * `__Host-` cookie only when the expiring `Set-Cookie` carries `Secure` and `Path=/` as well.
 */
export const sessionCookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});
