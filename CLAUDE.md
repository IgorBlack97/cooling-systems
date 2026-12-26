# cooling-crm

A local CRM for a single user. The UI is in Ukrainian; code and comments are in English.
Full rules: `docs/architecture-map.md` and `docs/adr/`.

## Commands

- `pnpm dev` / `pnpm start` — http://localhost:4888; `start` applies pending migrations first
- `pnpm build`, `pnpm lint`, `pnpm test` (unit, no database)
- `pnpm test:integration` — needs `pnpm build`, `pnpm db:up`, `pnpm db:migrate:test`
- `pnpm test:e2e` — browser passes; same needs as integration, plus `pnpm exec playwright install chromium`
- `pnpm db:up`, `pnpm db:migrate`, `pnpm db:rollback` (`:test` variants for the test database)

## Layout

- `src/app/` — routes only; they assemble pages from modules.
- `src/modules/<name>/` — `domain/` (pure functions and types, no database or React),
  `data/` (SQL), `actions/` (server actions: validation, transaction), `ui/` (components).
- Import another module only through its `index.ts`.
- `src/shared/` — `db/`, `money/`, `ui/` (shadcn/ui copies), `lib/`.

## Conventions

- Plain SQL through `mysql2` with `?` parameters. No ORM or query builder. SQL lives in `data/`.
- Stock changes happen in one transaction with `SELECT ... FOR UPDATE`.
- IDs are `BIGINT UNSIGNED AUTO_INCREMENT`; the order number is its `id`.
- Money: `DECIMAL` in the database, strings at the boundary, `decimal.js` in calculations.
  Order totals are rounded to kopiyky; the unit price is not rounded.
- Server actions validate input with Zod and return `{ ok: true, data }` or
  `{ ok: false, fieldErrors, message }`. Exceptions are for faults only.
- Migrations: `db/migrations/<YYYYMMDDHHMMSS>_<name>.sql` with `-- migrate:up` and `-- migrate:down`.
- Unit tests sit next to the code (`*.test.ts`); integration tests are in `tests/integration/`.

## Safety

- On the owner's computer the app and the database listen on `127.0.0.1` only. There is no login.
- In the Home Assistant app (`Dockerfile`, `docker/`, `home-assistant/`) every request must carry a session
  of a user from the app configuration (`src/proxy.ts`, ADR 0005); only the login page is open. Publish no ports;
  MySQL stays inside.
- `.dockerignore` lists what may enter the image; never allow `.env` or `private-data/`.
- Real data (`private-data/`, `*.xlsx`, `.env`) never goes into git.
