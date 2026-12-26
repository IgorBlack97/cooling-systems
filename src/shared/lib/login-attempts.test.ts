import { afterEach, expect, test, vi } from "vitest";
import { createLoginAttempts } from "./login-attempts";

afterEach(() => {
  vi.useRealTimers();
});

function failing(address: string, times: number) {
  const attempts = createLoginAttempts();
  for (let i = 0; i < times; i++) attempts.fail(address);
  return attempts;
}

test("the tenth failure stops an address for 15 minutes", () => {
  vi.useFakeTimers();
  expect(failing("203.0.113.7", 9).blocked("203.0.113.7")).toBe(false);

  const attempts = failing("203.0.113.7", 10);
  expect(attempts.blocked("203.0.113.7")).toBe(true);
  expect(attempts.blocked("203.0.113.8")).toBe(false);

  vi.advanceTimersByTime(15 * 60 * 1000);
  expect(attempts.blocked("203.0.113.7")).toBe(false);
});

test("addresses of one IPv6 network are counted together", () => {
  const attempts = failing("2001:db8:1:2:3:4:5:6", 10);

  expect(attempts.blocked("2001:db8:1:2:9:9:9:9")).toBe(true);
  expect(attempts.blocked("2001:db8:1:3:3:4:5:6")).toBe(false);
});

test("signing in forgets the failures", () => {
  const attempts = failing("203.0.113.7", 10);
  attempts.succeed("203.0.113.7");

  expect(attempts.blocked("203.0.113.7")).toBe(false);
});
