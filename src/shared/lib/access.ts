import { createHmac, timingSafeEqual } from "node:crypto";
import { errors, jwtVerify, SignJWT } from "jose";
import { z } from "zod";

// Set only where the CRM is published. Nothing set means the owner's computer, which has no login.
const VARIABLES = ["PUBLIC_HOST", "SESSION_KEY", "USERS"] as const;

const usersSchema = z
  .array(
    z.object({
      login: z.string().trim().min(1),
      password: z.string().min(1),
      name: z.string().trim().nullish(),
    }),
  )
  .min(1);

// `name` is what the CRM shows: the one from the configuration, or the login.
type User = { login: string; password: string; name: string; key: Uint8Array };
export type Access = { host: string; users: Map<string, User> };
export type Session = { login: string; name: string; issuedAt: number };

// The longest a browser agrees to keep a cookie. Every visit moves the end further,
// so a device stays signed in until its user signs out.
const SESSION_SECONDS = 400 * 24 * 60 * 60;
const RENEW_AFTER_SECONDS = 24 * 60 * 60;

// The prefix makes the browser refuse the cookie from another subdomain or without HTTPS.
export const SESSION_COOKIE = "__Host-session";

// Phones like to start a login with a capital letter.
const normalize = (login: string) => login.trim().normalize("NFC").toLowerCase();

const digest = (key: string, ...parts: string[]) =>
  createHmac("sha256", key).update(JSON.stringify(parts)).digest();

// A half-filled configuration throws: it must never be served as if no check was asked for.
export function readAccess(env: Record<string, string | undefined>): Access | null {
  if (VARIABLES.every((name) => env[name] === undefined)) return null;

  const [host, sessionKey, list] = VARIABLES.map((name) => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`${name} is not set, see docker/run.mjs`);
    return value;
  });
  const users = new Map<string, User>();
  for (const { login, password, name } of usersSchema.parse(JSON.parse(list))) {
    const id = normalize(login);
    if (users.has(id)) throw new Error(`USERS has the login ${login} twice`);
    // The key depends on the password, so changing it signs the user out on every device.
    users.set(id, { login, password, name: name || login, key: digest(sessionKey, id, password) });
  }
  return { host, users };
}

function createToken({ login, key }: User): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: "HS256", kid: normalize(login) })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(key);
}

// Returns the token of a new session, or null when the login or the password is wrong.
export async function signIn(access: Access, login: string, password: string): Promise<string | null> {
  const user = access.users.get(normalize(login));
  // Digests have the same length and are compared in constant time.
  const matches = timingSafeEqual(digest("password", password), digest("password", user?.password ?? ""));
  return user && matches ? createToken(user) : null;
}

export async function readSession(access: Access, token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    let user: User | undefined;
    const { payload } = await jwtVerify(
      token,
      ({ kid }) => {
        user = access.users.get(kid ?? "");
        if (!user) throw new errors.JWKSNoMatchingKey();
        return user.key;
      },
      { algorithms: ["HS256"], requiredClaims: ["iat", "exp"] },
    );
    return { login: user!.login, name: user!.name, issuedAt: payload.iat! };
  } catch (error) {
    if (error instanceof errors.JOSEError) return null;
    throw error;
  }
}

// A fresh token for a session older than a day, so not every response carries a cookie.
export async function renewSession(access: Access, session: Session): Promise<string | null> {
  if (Date.now() / 1000 - session.issuedAt < RENEW_AFTER_SECONDS) return null;
  return createToken(access.users.get(normalize(session.login))!);
}

// The value of Set-Cookie; null removes the cookie.
export function sessionCookie(token: string | null): string {
  const age = token ? SESSION_SECONDS : 0;
  return `${SESSION_COOKIE}=${token ?? ""}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
}
