import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";

// Set only where the CRM is published through Cloudflare. Nothing set means the owner's computer.
const VARIABLES = ["PUBLIC_HOST", "ACCESS_ISSUER", "ACCESS_AUDIENCE", "ACCESS_EMAILS"] as const;

export type Access = { host: string; issuer: string; audience: string; emails: Set<string> };

// A half-filled configuration throws: it must never be served as if no check was asked for.
export function readAccess(env: Record<string, string | undefined>): Access | null {
  if (VARIABLES.every((name) => env[name] === undefined)) return null;

  const [host, issuer, audience, emails] = VARIABLES.map((name) => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`${name} is not set, see docker/run.mjs`);
    return value;
  });
  return {
    host,
    issuer,
    audience,
    emails: new Set(emails.split(",").map((email) => email.trim().toLowerCase()).filter(Boolean)),
  };
}

// Cloudflare rotates the keys, so they are fetched and cached instead of being stored.
export function remoteKeys({ issuer }: Access): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
}

// The email is checked here as well: a policy that lets everyone in still signs valid tokens.
export async function isAllowed(token: string | null, access: Access, keys: JWTVerifyGetKey): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: access.issuer,
      audience: access.audience,
      algorithms: ["RS256"],
      requiredClaims: ["exp"],
    });
    return typeof payload.email === "string" && access.emails.has(payload.email.toLowerCase());
  } catch (error) {
    console.error("Access token refused:", error instanceof Error ? error.message : error);
    return false;
  }
}
