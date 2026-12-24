import { getDb } from "../../../shared/db/instance";
import { type AuthService, createAuthService } from "./service";

export { LOCKOUT_FAILURES, LOCKOUT_WINDOW_MS, SESSION_TTL_MS } from "./service";
export type { AuthService };

/** The public surface of the auth module, bound to the process database. */
export function auth(): AuthService {
  return createAuthService({ db: getDb() });
}
