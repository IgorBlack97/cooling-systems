import { cookies } from "next/headers";
import { readAccess, readSession, type Session, SESSION_COOKIE } from "./access";

// The signed-in user of this request; null on the owner's computer, where there is no login.
export async function currentSession(): Promise<Session | null> {
  const access = readAccess(process.env);
  return access && readSession(access, (await cookies()).get(SESSION_COOKIE)?.value);
}
