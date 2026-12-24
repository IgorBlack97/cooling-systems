import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "__Host-session";
const OPEN_PATHS = ["/login", "/healthz"];

/**
 * An extra layer only: a request without the session cookie goes to the login page before any page runs.
 * It does not check the session itself; every page of `(app)` and every Server Action does (ADR-0001).
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (OPEN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
