import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_COOKIE_MAX_AGE_SECONDS, sessionCookieOptions } from "./app/_lib/session-cookie";

const OPEN_PATHS = ["/login", "/healthz"];

/**
 * An extra layer only: a request without the session cookie goes to the login page before any page runs.
 * It does not check the session itself; every page of `(app)` and every Server Action does (ADR-0001).
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (OPEN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    // The session lasts 30 days from the last activity, so the browser's cookie is renewed with it (ADR-0003).
    const response = NextResponse.next();
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(SESSION_COOKIE_MAX_AGE_SECONDS));
    return response;
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
