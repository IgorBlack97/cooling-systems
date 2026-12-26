const LIMIT = 10;
const WINDOW_MS = 15 * 60 * 1000;
const PRUNE_FROM = 1000;

// Failed logins of one address. Counted per address and not per login,
// so a stranger cannot lock the owner out. Kept in memory: a restart forgets them.
export function createLoginAttempts() {
  const failures = new Map<string, { count: number; until: number }>();

  // One home or phone gets a whole /64 of IPv6 addresses.
  const keyOf = (address: string) => (address.includes(":") ? address.split(":").slice(0, 4).join(":") : address);

  return {
    blocked(address: string): boolean {
      const entry = failures.get(keyOf(address));
      return entry !== undefined && entry.until > Date.now() && entry.count >= LIMIT;
    },
    fail(address: string) {
      const now = Date.now();
      if (failures.size >= PRUNE_FROM) {
        for (const [key, { until }] of failures) if (until <= now) failures.delete(key);
      }
      const key = keyOf(address);
      const entry = failures.get(key);
      if (entry && entry.until > now) entry.count += 1;
      else failures.set(key, { count: 1, until: now + WINDOW_MS });
    },
    succeed(address: string) {
      failures.delete(keyOf(address));
    },
  };
}
