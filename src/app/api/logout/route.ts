import { sessionCookie } from "@/shared/lib/access";

export function POST() {
  return new Response(null, {
    status: 303,
    headers: { Location: "/login", "Set-Cookie": sessionCookie(null) },
  });
}
