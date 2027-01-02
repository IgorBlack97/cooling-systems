---
status: current
mode: greenfield-bootstrap
updated_at: "2027-01-02"
reflects_commit: "9763550"
language: "typescript, node 24"
build_cmd: "pnpm build"
test_cmd: "pnpm test"
lint_cmd: "pnpm lint"
migration_tool: "dbmate"
frontend: "next.js + react + tailwind + shadcn/ui"
---

# Architecture map — cooling-systems

> Стан коду на коміт із `reflects_commit`. Таблиці й колонки описує [data-model.md](./features/cooling-crm/data-model.md),
> сервер, випуск версій і резервні копії — [operations.md](./operations.md).

## Stack

- Language / runtime: TypeScript, Node 24, менеджер пакетів pnpm ([ADR-0001](./adr/0001-build-a-single-nextjs-app.md))
- Frameworks: Next.js 16 (App Router), React 19, Tailwind CSS, shadcn/ui, Zod, `decimal.js`
- Database: MySQL 8.4 в окремому контейнері, драйвер `mysql2`, міграції `dbmate` ([ADR-0003](./adr/0003-use-plain-sql-on-a-dedicated-mysql-container.md))
- Build / test / lint: `pnpm build`, `pnpm test` (формули, без бази), `pnpm test:integration` (на тестовій базі), `pnpm test:e2e` (у браузері, на тестовій базі), `pnpm lint`
- Run: `pnpm dev` або `pnpm start`, адреса `http://localhost:4888`; на сервері — застосунок Home Assistant (`Dockerfile`, `docker/run.mjs`)
- Database commands: `pnpm db:up` (контейнер), `pnpm db:migrate`, `pnpm db:rollback`

## C4 — system as it is

```mermaid
C4Container
    title Containers of cooling-crm
    Person(owner, "Власник", "Має доступ до обох середовищ")
    Person(contractor, "Підрядник", "Лише сервер")
    System_Boundary(local, "Комп'ютер Власника") {
        Container(app, "cooling-crm", "Next.js 16, Node 24", "Без входу, порт 4888")
        ContainerDb(db, "cooling-crm-db", "MySQL 8.4 у Docker", "Порт 3307")
    }
    System_Ext(tunnel, "Cloudflare Tunnel", "HTTPS без відкритих портів")
    System_Ext(telegram, "Telegram Bot API", "Картки замовлень у групі")
    System_Boundary(server, "Застосунок Home Assistant, один контейнер") {
        Container(sapp, "cooling-crm", "Next.js 16, Node 24", "Вхід за логіном і паролем, порт 4888")
        ContainerDb(sdb, "MySQL", "MySQL 8.4", "/data/mysql, порт 3306 лише всередині")
    }
    Rel(owner, app, "Браузер, localhost:4888")
    Rel(app, db, "SQL через mysql2, 127.0.0.1:3307")
    Rel(owner, tunnel, "Браузер")
    Rel(contractor, tunnel, "Браузер")
    Rel(tunnel, sapp, "HTTP")
    Rel(sapp, sdb, "SQL через mysql2, 127.0.0.1:3306")
    Rel(sapp, telegram, "HTTPS, фонова задача")
```

## Module inventory

| Module | Path | Layers | Wired at | Responsibility |
|---|---|---|---|---|
| inventory | `src/modules/inventory/` | domain/data/actions/ui | `src/app/inventory/` | партії п'яти видів запчастин: у дорозі, на складі, списані; залишки, їхня вартість та історія партій |
| orders | `src/modules/orders/` | domain/data/actions/ui | `src/app/orders/` | замовлення, розрахунок, стани, борг підряднику, пошук, історія змін |
| settings | `src/modules/settings/` | domain/data/actions/ui | `src/app/settings/` | ціна грама, податок, комісія власника |
| notifications | `src/modules/notifications/` | domain/data/worker/actions/ui | `src/instrumentation.ts`, `src/app/orders/` | картки замовлень у групі Telegram і попередження про них |
| presets | `src/modules/presets/` | domain/data/actions/ui | `src/app/settings/`, `src/app/orders/new/` | шаблони, з яких заповнюється нове замовлення |
| statistics | `src/modules/statistics/` | domain/data/ui | `src/app/statistics/` | підсумки за роками й місяцями; лише читає замовлення і склад ([правила](./features/statistics/README.md)) |
| shared | `src/shared/` | db/money/ui/lib | з модулів | пул з'єднань, гроші, спільні UI-примітиви, перевірка входу |
| вхід | `src/proxy.ts`, `src/shared/lib/access.ts`, `src/shared/lib/session.ts` | — | `src/app/login/`, `src/app/api/login`, `src/app/api/logout` | сесія на сервері; локально лише перевірка `Host` |

## Conventions (cited — the rules a new feature must match)

Правила пояснюють ADR; як приклад коду бери модуль `orders` або `inventory`.

- **Module wiring / registration:** `src/app/` містить лише маршрути й збирає сторінку з модуля. Шари модуля: `domain/` (чисті функції й типи, без бази та React), `data/` (SQL), `actions/` (серверні дії: перевірка, транзакція), `ui/` (компоненти) — [ADR-0002](./adr/0002-organise-code-as-feature-modules.md)
- **Error handling:** серверна дія перевіряє вхід схемою Zod і повертає `{ ok: true, data }` або `{ ok: false, fieldErrors, message }`. Порушення правил домену повертаються цим самим форматом, винятки лишаються для несправностей — [ADR-0002](./adr/0002-organise-code-as-feature-modules.md)
- **IDs:** `BIGINT UNSIGNED AUTO_INCREMENT`; номер замовлення — це його `id` — [ADR-0003](./adr/0003-use-plain-sql-on-a-dedicated-mysql-container.md)
- **Persistence / DB access:** звичайний SQL через `mysql2` з параметрами `?`, без ORM і конструктора запитів. SQL живе лише в `data/`. Зміна складу йде однією транзакцією з `SELECT ... FOR UPDATE` — [ADR-0003](./adr/0003-use-plain-sql-on-a-dedicated-mysql-container.md)
- **Money:** `DECIMAL` у базі, рядки на межі з базою, `decimal.js` у розрахунках; суми замовлення округлюються до копійки, ціна за штуку в розрахунках не округлюється (spec §6) — [ADR-0003](./adr/0003-use-plain-sql-on-a-dedicated-mysql-container.md)
- **Migrations:** `db/migrations/<YYYYMMDDHHMMSS>_<name>.sql` з блоками `-- migrate:up` і `-- migrate:down`. Пари `*.up.sql` / `*.down.sql`, які `data-model` готує в теці фічі, під час перенесення зливаються в один такий файл — [ADR-0003](./adr/0003-use-plain-sql-on-a-dedicated-mysql-container.md)
- **Tests:** Vitest. Unit-тести поруч із кодом (`*.test.ts`), інтеграційні — `tests/integration/`, браузерні — `tests/e2e/`, обидва на базі `cooling_crm_test` у тому самому контейнері — [ADR-0001](./adr/0001-build-a-single-nextjs-app.md)
- **Inter-module communication:** прямі виклики функцій; чужий модуль імпортується лише через його `index.ts` — [ADR-0002](./adr/0002-organise-code-as-feature-modules.md)
- **UI / styling:** компоненти shadcn/ui + Tailwind, інтерфейс українською — [ADR-0001](./adr/0001-build-a-single-nextjs-app.md)

## Datastores

| Store | Engine | Accessed via | Notes |
|---|---|---|---|
| `cooling_crm` | MySQL 8.4, Docker | `mysql2`, `127.0.0.1:3307` | локальні дані в named volume `cooling-crm_db-data`; доступна також із MySQL Workbench |
| `cooling_crm_test` | той самий контейнер | `mysql2` | тести очищують її; робочу базу тести не чіпають |
| `cooling_crm` на сервері | MySQL 8.4 у контейнері застосунку | `mysql2`, `127.0.0.1:3306` | `/data/mysql`; окремі дані, з локальною базою не синхронізуються |

## Frontend / UI foundation

- **Component library / design system:** shadcn/ui, копії компонентів у `src/shared/ui/`
- **Design tokens:** CSS-змінні в `src/app/globals.css`; `--chart-1…5` — кольори графіків
- **Charts:** власний `src/modules/statistics/ui/column-chart.tsx`, сторонньої бібліотеки немає
- **Styling approach:** Tailwind CSS
- **Shared primitives:** Button, Input, Select, Checkbox, Table, Dialog, Sheet; поверх них `form-dialog`, `form-field`, `record-table`, `tiles`, `toast`, `unsaved-guard`, `use-server-action`, `use-reveal-mistake`, `tracking-number`
- **State / data-fetching:** серверні компоненти читають дані, серверні дії пишуть; окремого сховища стану немає
- **Closest UI precedent:** список — `src/modules/orders/ui/orders-view.tsx`; бічні панелі й діалоги — `src/modules/inventory/ui/batch-dialogs.tsx`; форма — `src/modules/orders/ui/order-form.tsx`; підсумки й графіки — `src/modules/statistics/ui/year-view.tsx`

## Where things live / closest precedents

- Нова функція → модуль у `src/modules/<name>/` із тими самими чотирма шарами та маршрут у `src/app/<name>/`.
- Новий екран → компоненти з `src/shared/ui/`, складені в `ui/` свого модуля.

## Constraints & known tech-debt

- Відправник карток — фонова задача в процесі CRM (`src/instrumentation.ts`), розрахована на один екземпляр. Без налаштувань Telegram він нічого не надсилає ([operations.md](./operations.md)).
- Застосунок слухає лише `127.0.0.1:4888`, база — лише `127.0.0.1:3307` (spec AC-25). Входу на комп'ютері Власника немає.
- На сервері CRM працює як застосунок Home Assistant за Cloudflare Tunnel ([ADR-0004](./adr/0004-publish-as-a-home-assistant-app-behind-cloudflare-access.md)) із власним логіном і паролем: `src/proxy.ts` перевіряє сесію кожного запиту ([ADR-0005](./adr/0005-sign-in-with-a-login-and-password.md)). Ролей ще немає: кожен користувач бачить і змінює все.
- Контейнер бази стороннього проєкту (`mysql-db`, порт 3306) не використовується.
- Пуш у `main` випускає нову версію для сервера, а її міграції змінюють справжні дані ([operations.md](./operations.md)).
- Локальна база резервних копій не має (spec §3): `docker compose down -v` або видалення volume стирає її. Серверна входить у копію Home Assistant; відновлення з неї ще не пробували.
- Локальна CRM доступна, лише коли запущений Docker.
- Реальні дані (`private-data/`, `*.xlsx`, `.env*`) не потрапляють у git.

## Reconciliation with the authored architecture doc

Окремого авторського документа архітектури немає; ця карта є поточним орієнтиром.
