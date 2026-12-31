import { SignJWT } from "jose";
import { afterEach, expect, test, vi } from "vitest";
import { type Access, readAccess, readSession, renewSession, sessionCookie, signIn } from "./access";

const DAY = 24 * 60 * 60 * 1000;
const users = [
  { login: "Owner", password: "owner-password" },
  { login: "Підрядник", password: "contractor-password" },
];
const env = { PUBLIC_HOST: "crm.example.com", SESSION_KEY: "key", USERS: JSON.stringify(users) };
const access = readAccess(env)!;

const later = (time: number) => vi.useFakeTimers({ now: Date.now() + time });
const withUsers = (list: object[]): Access => readAccess({ ...env, USERS: JSON.stringify(list) })!;

afterEach(() => {
  vi.useRealTimers();
});

test("no configuration means the owner's computer", () => {
  expect(readAccess({})).toBeNull();
});

test.each(Object.keys(env))("a configuration without %s is refused", (name) => {
  expect(() => readAccess({ ...env, [name]: undefined })).toThrow(name);
  expect(() => readAccess({ ...env, [name]: " " })).toThrow(name);
});

test.each([
  ["no users", []],
  ["an empty password", [{ login: "owner", password: "" }]],
  ["the same login twice", [users[0], { login: "owner ", password: "another" }]],
])("a configuration with %s is refused", (_, list) => {
  expect(() => withUsers(list)).toThrow();
});

test.each([
  ["Owner", "owner-password", "Owner"],
  [" owner ", "owner-password", "Owner"],
  ["підрядник", "contractor-password", "Підрядник"],
])("signs %j in", async (login, password, name) => {
  const token = await signIn(access, login, password);

  expect(await readSession(access, token!)).toMatchObject({ login: name });
});

test.each([
  ["owner", "contractor-password"],
  ["owner", "Owner-password"],
  ["owner", ""],
  ["stranger", "owner-password"],
  ["stranger", ""],
  ["", ""],
])("refuses the login %j with the password %j", async (login, password) => {
  expect(await signIn(access, login, password)).toBeNull();
});

test("shows the name of a user, or the login without one, and a new name keeps the session", async () => {
  const token = await signIn(access, "owner", "owner-password");
  const shown = async (name?: string | null) =>
    (await readSession(withUsers([{ ...users[0], name }]), token!))?.name;

  expect(await shown(" Майстерня ")).toBe("Майстерня");
  for (const name of [undefined, null, "", " "]) expect(await shown(name)).toBe("Owner");
});

test("a session lasts 400 days without a visit", async () => {
  const token = await signIn(access, "owner", "owner-password");

  later(399 * DAY);
  expect(await readSession(access, token!)).not.toBeNull();
  later(2 * DAY);
  expect(await readSession(access, token!)).toBeNull();
});

test("a visit after a day starts the 400 days again", async () => {
  const token = await signIn(access, "owner", "owner-password");
  expect(await renewSession(access, (await readSession(access, token!))!)).toBeNull();

  later(399 * DAY);
  const renewed = await renewSession(access, (await readSession(access, token!))!);
  later(399 * DAY);
  expect(await readSession(access, renewed!)).toMatchObject({ login: "Owner" });
});

test("a new password or a removed user ends the sessions, others keep theirs", async () => {
  const owner = await signIn(access, "owner", "owner-password");
  const contractor = await signIn(access, "підрядник", "contractor-password");
  const changed = withUsers([{ ...users[0], password: "new-password" }, users[1]]);

  expect(await readSession(changed, owner!)).toBeNull();
  expect(await readSession(changed, contractor!)).not.toBeNull();
  expect(await readSession(withUsers([users[0]]), contractor!)).toBeNull();
});

test("refuses a missing, broken, unsigned or foreign token", async () => {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = { iat: 1, exp: 4e9 };
  const foreign = await signIn(readAccess({ ...env, SESSION_KEY: "other" })!, "owner", "owner-password");
  const endless = await new SignJWT()
    .setProtectedHeader({ alg: "HS256", kid: "owner" })
    .setIssuedAt()
    .sign(access.users.get("owner")!.key);

  for (const token of [
    undefined,
    "",
    "nonsense",
    `${part({ alg: "none", kid: "owner" })}.${part(claims)}.`,
    `${part({ alg: "HS256" })}.${part(claims)}.AAAA`,
    foreign!,
    endless,
  ]) {
    expect(await readSession(access, token)).toBeNull();
  }
});

test("signing out removes the cookie", () => {
  expect(sessionCookie(null)).toContain("Max-Age=0;");
});
