import { type NextRequest, NextResponse } from "next/server";
import { readAccess, readSession, renewSession, SESSION_COOKIE, sessionCookie } from "@/shared/lib/access";
import { NO_SESSION } from "@/shared/lib/no-session";

// On the owner's computer there is no login: only the browser on it may talk to the app.
// Checking Host also stops a foreign page that resolves its own name to 127.0.0.1.
const LOCAL_HOSTS = new Set(["127.0.0.1:4888", "localhost:4888"]);

// On the server every request must carry a session, see src/app/login.
const access = readAccess(process.env);

// What the login page itself needs. A POST to the page is left out on purpose:
// Next.js could take it for a call of any server action.
function isPublic(method: string, pathname: string) {
  if (method === "POST") return pathname === "/api/login";
  return (method === "GET" || method === "HEAD") && (pathname === "/login" || pathname.startsWith("/_next/static/"));
}

function redirectTo(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  return NextResponse.redirect(url);
}

// The exact type makes Next.js pass the text on to the page that called the action.
function noSession() {
  return new NextResponse(NO_SESSION, { status: 401, headers: { "Content-Type": "text/plain" } });
}

export async function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const allowed = access ? host === access.host : LOCAL_HOSTS.has(host);
  if (!allowed) return new NextResponse("Forbidden", { status: 403 });
  if (!access) return NextResponse.next();

  const { method } = request;
  const { pathname } = request.nextUrl;
  const reads = method === "GET" || method === "HEAD";
  const session = await readSession(access, request.cookies.get(SESSION_COOKIE)?.value);

  if (!session) {
    if (isPublic(method, pathname)) return NextResponse.next();
    return reads ? redirectTo(request, "/login") : noSession();
  }

  const response = reads && pathname === "/login" ? redirectTo(request, "/orders") : NextResponse.next();
  // Only while reading, so signing out is never undone by a renewed cookie.
  const renewed = reads ? await renewSession(access, session) : null;
  if (renewed) response.headers.append("Set-Cookie", sessionCookie(renewed));
  return response;
}
