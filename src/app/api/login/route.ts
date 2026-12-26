import { readAccess, sessionCookie, signIn } from "@/shared/lib/access";
import { createLoginAttempts } from "@/shared/lib/login-attempts";

const access = readAccess(process.env);
const attempts = createLoginAttempts();

const redirectTo = (location: string, headers?: HeadersInit) =>
  new Response(null, { status: 303, headers: { ...headers, Location: location } });

// A route and not a server action: without a session no server action may be called at all.
export async function POST(request: Request) {
  if (!access) return redirectTo("/orders");
  // Another site must not sign a visitor in to an account of its choice.
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response("Forbidden", { status: 403 });

  // Set by Cloudflare, which replaces whatever the visitor sends.
  const address = request.headers.get("cf-connecting-ip") ?? "unknown";
  if (attempts.blocked(address)) return redirectTo("/login?error=limit");

  const form = await request.formData().catch(() => null);
  const token = await signIn(access, String(form?.get("login") ?? ""), String(form?.get("password") ?? ""));
  if (!token) {
    attempts.fail(address);
    console.error("Login refused for", address);
    return redirectTo("/login?error=wrong");
  }

  attempts.succeed(address);
  return redirectTo("/orders", { "Set-Cookie": sessionCookie(token) });
}
