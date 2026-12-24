---
id: T4
title: "Перенести міграцію 01 (акаунти, сесії, невдалі входи) у живий каталог і описати схему Drizzle"
layer: "migration"
deps: ["T1"]
blocks: ["T3", "T5", "T12"]
acs: ["AC-03"]
files_hint: ["docs/features/cooling-systems/migrations/01_create_auth.*", "migrations/", "src/shared/db/schema.ts", "src/shared/db/schema/auth.ts", "tests/migrations.test.ts"]
owner: "Igor Black"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T4 — Перенести міграцію 01 (акаунти, сесії, невдалі входи) у живий каталог і описати схему Drizzle

## Place in the sequence

- **Blocked by:** T1 — Налаштувати спільну основу БД: FK, UnitOfWork, UUIDv7, цілочисельне округлення · **Blocks:** T3 — Захистити контейнер і додати запуск міграцій та CLI-команд при старті, T5 — Перенести міграції 02 (склад) і 03 (замовлення) у живий каталог і описати схему Drizzle, T12 — Реалізувати вхід, серверні сесії, блокування за логіном і створення акаунтів · **Wave:** 2, стартує після завершення T1 (найдовший ланцюг до цієї задачі).
- **Lane:** міграції завжди серіалізуються (впорядкована послідовність); ділить файли з T5 (`migrations/`); T6 (`migrations/`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> **As a** Користувач
> **I want** входити у власний акаунт
> **So that** я бачу дані системи, а Стороння особа їх не бачить
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає таблиці `accounts`, `sessions` і `login_failures`, на яких стоїть вхід і блокування за логіном без розкриття існування акаунта.

## Inlined context

**Що промотується (застейджено `/sdd:data-model`):**

> | Ordinal | Пара | Модуль | Таблиці |
> |---|---|---|---|
> | 01 | `01_create_auth.up.sql` / `.down.sql` | auth | `accounts`, `sessions`, `login_failures` |
>
> — `_audit/data-model-2026-12-24.md §Статус міграцій, abridged` · full text: [_audit/data-model-2026-12-24.md](../_audit/data-model-2026-12-24.md)

**Як промотувати (data-model audit):**

> Живий каталог: `migrations/0000_init.sql`, журнал `meta/_journal.json` (drizzle-kit, SQLite, нумерація `NNNN_`). Наступний номер ≈ `0001`; реальний номер призначає `implement` у момент промоції. `drizzle-kit` не має `down`, тому `.down.sql` кладеться поруч поза журналом (Finding F-3 у `data-model.md`). Застейджені файли вже містять маркери `--> statement-breakpoint`.
>
> — `_audit/data-model-2026-12-24.md §Підказка для промоції, verbatim` · full text: [_audit/data-model-2026-12-24.md](../_audit/data-model-2026-12-24.md)

**Форма промоції `.down.sql`:**

> - **Finding F-3 (drizzle-kit і down):** `drizzle-kit` генерує лише прямі міграції (`NNNN_name.sql` + `meta/_journal.json`) і не знає `.down.sql`. Застейджені пари переносяться так: `.up.sql` → `migrations/NNNN_<name>.sql` (+ запис у журналі), `.down.sql` → поруч як `NNNN_<name>.down.sql` поза журналом. Рішення про форму промоції ухвалює `implement`.
>
> — `data-model.md §Findings, F-3, verbatim` · full text: [data-model.md](../data-model.md)

> **Примітка:** блок = ≥ 10 невдач у вікні 15 хв; окремої колонки `blocked_until` немає, `domain` виводить блок із рядків (див. TBD-4).
>
> — `data-model.md §Entities, login_failures, verbatim` · full text: [data-model.md](../data-model.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

Створюється цією задачею (повні колонки `accounts` і `sessions` — у застейдженому SQL):

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `id` | TEXT | PK, UUIDv7 | |
> | `login` | TEXT | NOT NULL | нормалізований логін, **без FK**: рахується й для неіснуючих логінів (AC-03, не розкриває наявність акаунта) |
> | `failed_at` | TEXT | NOT NULL | |
>
> — `data-model.md §Entities, login_failures, abridged` · full text: [data-model.md](../data-model.md)

Застейджена пара: `docs/features/cooling-systems/migrations/01_create_auth.up.sql` / `01_create_auth.down.sql`.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

## Acceptance criteria

### AC-03 — error

> **Given** Користувач вводить неправильний пароль
> **When** він робить 10 невдалих спроб входу протягом 15 хвилин
> **Then** система відмовляє без підказки, що саме невірне, і блокує вхід у цей акаунт на 15 хвилин
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Скопіювати `01_create_auth.up.sql` у `migrations/0001_create_auth.sql` і додати запис у `migrations/meta/_journal.json`; `.down.sql` покласти поруч як `0001_create_auth.down.sql` поза журналом — `migrations/`.
- [ ] Описати `accounts`, `sessions`, `login_failures` у Drizzle (колонки, типи, індекси відповідають застейдженому SQL) — `src/shared/db/schema/auth.ts`, реекспорт у `src/shared/db/schema.ts`.
- [ ] Розширити `tests/migrations.test.ts`: застосувати до чистої бази, застосувати `.down.sql`, застосувати знову; перевірити `PRAGMA foreign_key_check` — `tests/migrations.test.ts`.
- [ ] Перевірити, що `npm run db:generate` не створює нову міграцію (знімок `meta` синхронізований зі схемою); якщо створює — узгодити знімок, не додаючи дублікатів `CREATE TABLE` — `migrations/meta/`.

## Edge cases

| Case | Behaviour |
|---|---|
| `login_failures.login` для неіснуючого акаунта | Рядок приймається (колонка без FK) — інакше AC-03 розкрив би, що акаунта немає. |
| Видалення акаунта | Його сесії видаляються каскадом (`ON DELETE CASCADE`). |
| `drizzle-kit generate` після промоції | Не повинен генерувати `CREATE TABLE` для вже створених таблиць. |

## Definition of Done

- [ ] Міграція застосовується, відкочується й застосовується знову на тимчасовому SQLite.
- [ ] `npm run db:generate` повідомляє, що змін немає.
- [ ] Усі FK цієї міграції мають індекс (`idx_sessions_account_id`).
- [ ] кожне Hard Rule, процитоване вище, досі виконується
- [ ] `npm run lint` і `npx tsc --noEmit` чисті
