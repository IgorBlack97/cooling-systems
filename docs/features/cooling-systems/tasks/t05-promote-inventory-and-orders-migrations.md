---
id: T5
title: "Перенести міграції 02 (склад) і 03 (замовлення) у живий каталог і описати схему Drizzle"
layer: "migration"
deps: ["T4"]
blocks: ["T6", "T14"]
acs: ["AC-23", "AC-63", "AC-65"]
files_hint: ["docs/features/cooling-systems/migrations/02_create_inventory.*", "docs/features/cooling-systems/migrations/03_create_orders.*", "migrations/", "src/shared/db/schema.ts", "src/shared/db/schema/inventory.ts", "src/shared/db/schema/orders.ts", "tests/migrations.test.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T5 — Перенести міграції 02 (склад) і 03 (замовлення) у живий каталог і описати схему Drizzle

## Place in the sequence

- **Blocked by:** T4 — Перенести міграцію 01 (акаунти, сесії, невдалі входи) у живий каталог і описати схему Drizzle · **Blocks:** T6 — Перенести міграції 04 (розподіли) і 05 (виплати) у живий каталог і описати схему Drizzle, T14 — Реалізувати сценарії довідників складу: компоненти, магазини, пресети, поріг · **Wave:** 3, стартує після завершення T4 (найдовший ланцюг до цієї задачі).
- **Lane:** міграції завжди серіалізуються (впорядкована послідовність); ділить файли з T4 (`migrations/`); T6 (`migrations/`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> **As a** Власник
> **I want** вибрати компоненти зі складу при створенні замовлення, з розбиттям кількості між партіями за FIFO
> **So that** залишки й собівартість замовлення оновлюються самі
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає таблиці компонентів, партій, пресетів, замовлень і налаштувань, без яких не можна ні вносити партії, ні створювати замовлення.

## Inlined context

**Що промотується (застейджено `/sdd:data-model`):**

> | Ordinal | Пара | Модуль | Таблиці |
> |---|---|---|---|
> | 02 | `02_create_inventory.up.sql` / `.down.sql` | inventory | `components`, `stores`, `batches`, `presets`, `preset_items` |
> | 03 | `03_create_orders.up.sql` / `.down.sql` | orders | `order_sources`, `settings` (+ seed), `orders`, `order_items` |
>
> — `_audit/data-model-2026-12-24.md §Статус міграцій, abridged` · full text: [_audit/data-model-2026-12-24.md](../_audit/data-model-2026-12-24.md)

**Як промотувати (data-model audit):**

> Живий каталог: `migrations/0000_init.sql`, журнал `meta/_journal.json` (drizzle-kit, SQLite, нумерація `NNNN_`). Наступний номер ≈ `0001`; реальний номер призначає `implement` у момент промоції. `drizzle-kit` не має `down`, тому `.down.sql` кладеться поруч поза журналом (Finding F-3 у `data-model.md`). Застейджені файли вже містять маркери `--> statement-breakpoint`.
>
> — `_audit/data-model-2026-12-24.md §Підказка для промоції, verbatim` · full text: [_audit/data-model-2026-12-24.md](../_audit/data-model-2026-12-24.md)

**Індекси, які мають з'явитись (вибірка):**

> | Index | Table / columns | Query it serves |
> |---|---|---|
> | `idx_batches_component_fifo` | `batches (component_id, purchase_date, id)` | потоки 1, 4, 5: партії компонента від найстарішої (дата, далі UUIDv7); панель, потік 10 |
> | `idx_orders_tracking_number` | `orders (tracking_number)` WHERE `tracking_number IS NOT NULL` | AC-23: усі замовлення за ТТН |
> | `uq_components_active_name` | UNIQUE `components (name)` WHERE `archived_at IS NULL` | AC-62: унікальність назви серед активних |
>
> — `data-model.md §Indexes, abridged` · full text: [data-model.md](../data-model.md)

**Seed у міграції 03:**

> 1. **Bootstrap** — `settings`: рядок `id = 1` (коефіцієнт 93, ціна грама 0) з `ON CONFLICT DO NOTHING`, у міграції 03. Акаунтів у міграціях немає.
>
> — `data-model.md §Seeds, verbatim` · full text: [data-model.md](../data-model.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

Створюються таблиці `components`, `stores`, `batches`, `presets`, `preset_items` (міграція 02) і `order_sources`, `settings`, `orders`, `order_items` (міграція 03). Повні колонки й обмеження — у застейджених SQL (джерело істини; Drizzle-схема лише дзеркалить їх):

- `docs/features/cooling-systems/migrations/02_create_inventory.up.sql` / `.down.sql`
- `docs/features/cooling-systems/migrations/03_create_orders.up.sql` / `.down.sql`

Ключові обмеження, які перевіряють тести цієї задачі:

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `order_number` | INTEGER | NOT NULL, UNIQUE, CHECK `> 0` | найбільший виданий + 1 в одній транзакції; номер не повторюється (замовлення не видаляються) |
> | `tracking_number` | TEXT | NULL | ТТН, не унікальна (AC-23) |
>
> — `data-model.md §Entities, orders, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

## Acceptance criteria

### AC-23 — happy path

> **Given** один клієнт замовив дві системи охолодження
> **When** Власник створює два окремі замовлення й вносить в обидва однакову ТТН
> **Then** система приймає обидва замовлення з однаковою ТТН і показує обидва за цією ТТН
>
> — `spec.md §5, AC-23, verbatim` · full text: [spec.md](../spec.md)

### AC-63 — error

> **Given** Користувач створює або перейменовує запис довідника
> **When** назва порожня або збігається з назвою іншого активного запису того ж довідника
> **Then** система блокує збереження й пояснює, що назва має бути непорожньою та унікальною
>
> — `spec.md §5, AC-63, verbatim` · full text: [spec.md](../spec.md)

### AC-65 — domain invariant

> **Given** замовлення з номером 107 скасовано до відправлення
> **When** Власник створює нове замовлення
> **Then** номер 107 не видається повторно, а нове замовлення отримує номер більший за найбільший виданий раніше
>
> — `spec.md §5, AC-65, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Промотувати `02_create_inventory` → `migrations/0002_create_inventory.sql`, `03_create_orders` → `migrations/0003_create_orders.sql` (порядок важливий: 03 посилається на `components`); `.down.sql` поруч, поза журналом — `migrations/`.
- [ ] Описати таблиці модуля `inventory` у Drizzle — `src/shared/db/schema/inventory.ts`; таблиці `orders` — `src/shared/db/schema/orders.ts`; реекспорт у `schema.ts`.
- [ ] Тести міграцій: апгрейд/даунгрейд/апгрейд; `settings` має рівно один рядок (93, 0); другий рядок `settings` відхилено; дубль активної назви відхилено, після архівації дозволено — `tests/migrations.test.ts`.
- [ ] Тест: два замовлення з однаковою ТТН вставляються (AC-23); дубль `order_number` відхилено (AC-65) — `tests/migrations.test.ts`.
- [ ] Перевірити, що `npm run db:generate` не пропонує нових змін — `migrations/meta/`.

## Edge cases

| Case | Behaviour |
|---|---|
| Дубль `order_number` | Відхиляється `UNIQUE` (номер не видається повторно). |
| Однакова ТТН у двох замовленнях | Приймається: індекс `idx_orders_tracking_number` не унікальний (AC-23). |
| Повторна міграція 03 | `INSERT … ON CONFLICT DO NOTHING` не дублює `settings`. |
| Порожня назва компонента | БД її не відхиляє (це правило `domain`, AC-63); тест фіксує, що перевірка живе в T8/T14, а не в SQL. |

## Definition of Done

- [ ] Обидві міграції застосовуються й відкочуються на тимчасовому SQLite; `foreign_key_check` порожній.
- [ ] `npm run db:generate` повідомляє, що змін немає.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
- [ ] `npm run lint` і `npx tsc --noEmit` чисті
