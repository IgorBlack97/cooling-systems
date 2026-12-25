import { type NextRequest, NextResponse } from "next/server";

// There is no login: only the owner's browser on this computer may talk to the app.
// Checking Host also stops a foreign page that resolves its own name to 127.0.0.1.
const ALLOWED_HOSTS = new Set(["127.0.0.1:4888", "localhost:4888"]);

export function proxy(request: NextRequest) {
  if (!ALLOWED_HOSTS.has(request.headers.get("host") ?? "")) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  return NextResponse.next();
}
