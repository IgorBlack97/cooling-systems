# cooling-crm

A CRM that runs on the owner's computer and, with its own separate database, as a Home Assistant app.
The UI is in Ukrainian; code and comments are in English.

Read before working on:
- structure and rules: `docs/architecture-map.md`, `docs/adr/`
- tables and columns: `docs/features/cooling-crm/data-model.md` (update it with every migration)
- the statistics page, its counting rules and limits: `docs/features/statistics/README.md`
- the server, releases, backups, moving data: `docs/operations.md`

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
- Statistics only read, through the `facts.ts` of `orders` and `inventory`. When a change alters order statuses, amounts,
  parts, `order_events` or dates, check that the statistics still count right.
- Unit tests sit next to the code (`*.test.ts`); integration tests are in `tests/integration/`.

## Safety

- On the owner's computer the app and the database listen on `127.0.0.1` only. There is no login.
- In the Home Assistant app (`Dockerfile`, `docker/`, `home-assistant/`) every request must carry a session
  of a user from the app configuration (`src/proxy.ts`, ADR 0005); only the login page is open. Publish no ports;
  MySQL stays inside.
- `.dockerignore` lists what may enter the image; never allow `.env` or `private-data/`.
- A push to `main` releases a new version to the server, and its migrations change real data.
- Real data (`private-data/`, `*.xlsx`, `.env`) never goes into git. Neither do the address of the CRM,
  passwords, or the schedule and location of backups; ask the owner if you need them.
