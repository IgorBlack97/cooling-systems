import { type NextRequest, NextResponse } from "next/server";
import { isAllowed, readAccess, remoteKeys } from "@/shared/lib/access";

// On the owner's computer there is no login: only the browser on it may talk to the app.
// Checking Host also stops a foreign page that resolves its own name to 127.0.0.1.
const LOCAL_HOSTS = new Set(["127.0.0.1:4888", "localhost:4888"]);

// On the server every request must carry the signature of Cloudflare Access.
const access = readAccess(process.env);
const keys = access && remoteKeys(access);

export async function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const allowed =
    access && keys
      ? host === access.host && (await isAllowed(request.headers.get("cf-access-jwt-assertion"), access, keys))
      : LOCAL_HOSTS.has(host);

  return allowed ? NextResponse.next() : new NextResponse("Forbidden", { status: 403 });
}
