import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, expect, test, vi } from "vitest";
import { isAllowed, readAccess } from "./access";

const env = {
  PUBLIC_HOST: "crm.example.com",
  ACCESS_ISSUER: "https://team.example.com",
  ACCESS_AUDIENCE: "crm-audience",
  ACCESS_EMAILS: "Owner@example.com, second@example.com",
};
const access = readAccess(env)!;

let ours: CryptoKeyPair;
let foreign: CryptoKeyPair;
let keys: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  ours = await generateKeyPair("RS256");
  foreign = await generateKeyPair("RS256");
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(ours.publicKey)), alg: "RS256" }] });
});

type Claims = { email?: string; issuer?: string; audience?: string; expires?: string };

function sign(key: CryptoKey, claims: Claims = {}) {
  const { email = "owner@example.com", issuer = access.issuer, audience = access.audience, expires = "1h" } = claims;
  return new SignJWT({ email })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime(expires)
    .sign(key);
}

test("no configuration means the owner's computer", () => {
  expect(readAccess({})).toBeNull();
});

test.each(Object.keys(env))("a configuration without %s is refused", (name) => {
  expect(() => readAccess({ ...env, [name]: undefined })).toThrow(name);
  expect(() => readAccess({ ...env, [name]: " " })).toThrow(name);
});

test.each(["owner@example.com", "OWNER@example.com", "second@example.com"])("lets %s in", async (email) => {
  expect(await isAllowed(await sign(ours.privateKey, { email }), access, keys)).toBe(true);
});

test.each<[string, Claims]>([
  ["another person", { email: "stranger@example.com" }],
  ["another team", { issuer: "https://other.example.com" }],
  ["another application", { audience: "other" }],
  ["an expired token", { expires: "-1m" }],
])("refuses %s", async (_, claims) => {
  expect(await isAllowed(await sign(ours.privateKey, claims), access, keys)).toBe(false);
});

test("refuses a missing, broken, unsigned or foreign token", async () => {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = { email: "owner@example.com", iss: access.issuer, aud: access.audience, exp: 4e9 };

  expect(await isAllowed(null, access, keys)).toBe(false);
  expect(await isAllowed("nonsense", access, keys)).toBe(false);
  expect(await isAllowed(`${part({ alg: "none" })}.${part(claims)}.`, access, keys)).toBe(false);
  expect(await isAllowed(await sign(foreign.privateKey), access, keys)).toBe(false);
});

test("refuses a token that never expires", async () => {
  const token = await new SignJWT({ email: "owner@example.com" })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(access.issuer)
    .setAudience(access.audience)
    .sign(ours.privateKey);

  expect(await isAllowed(token, access, keys)).toBe(false);
});
