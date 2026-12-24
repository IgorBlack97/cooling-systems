---
id: T6
title: "Перенести міграції 04 (розподіли) і 05 (виплати) у живий каталог і описати схему Drizzle"
layer: "migration"
deps: ["T5"]
blocks: ["T13", "T15"]
acs: ["AC-29", "AC-58"]
files_hint: ["docs/features/cooling-systems/migrations/04_create_allocations.*", "docs/features/cooling-systems/migrations/05_create_payouts.*", "migrations/", "src/shared/db/schema.ts", "src/shared/db/schema/inventory.ts", "src/shared/db/schema/payouts.ts", "tests/migrations.test.ts"]
owner: "Igor Black"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T6 — Перенести міграції 04 (розподіли) і 05 (виплати) у живий каталог і описати схему Drizzle

## Place in the sequence

- **Blocked by:** T5 — Перенести міграції 02 (склад) і 03 (замовлення) у живий каталог і описати схему Drizzle · **Blocks:** T13 — Реалізувати сценарії складу: партії, залишки, пропозиція FIFO, розподіл і звільнення компонентів, T15 — Реалізувати сценарії виплат: створення й синхронізація належного, відмітка «віддано», баланс Батька · **Wave:** 4, стартує після завершення T5 (найдовший ланцюг до цієї задачі).
- **Lane:** міграції завжди серіалізуються (впорядкована послідовність); ділить файли з T4 (`migrations/`); T5 (`migrations/`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> **As a** Власник
> **I want** скасувати замовлення в будь-який момент, зокрема після відправлення чи отримання, і за потреби внести збиток скасованого замовлення
> **So that** компоненти повертаються на склад, виплата за замовленням анулюється, а збиток (наприклад, пошта) видно окремо й він не зачіпає частку Батька
>
> — `spec.md §4, US-08, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає таблиці `allocations` і `payouts`: звільнений розподіл не видаляється (повернення в ті самі партії, «коли-небудь списували»), а виплата замовлення має `due` і `given`.

## Inlined context

**Що промотується (застейджено `/sdd:data-model`):**

> | Ordinal | Пара | Модуль | Таблиці |
> |---|---|---|---|
> | 04 | `04_create_allocations.up.sql` / `.down.sql` | inventory | `allocations` (FK на `orders`) |
> | 05 | `05_create_payouts.up.sql` / `.down.sql` | payouts | `payouts` |
>
> — `_audit/data-model-2026-12-24.md §Статус міграцій, abridged` · full text: [_audit/data-model-2026-12-24.md](../_audit/data-model-2026-12-24.md)

**Hard rule (межі модулів у схемі):**

> - **Finding F-2 (міжмодульний FK):** `allocations.order_id → orders(id)` — залежність `inventory → orders` на рівні схеми, а ADR-0009 дозволяє лише `orders → inventory`. У Drizzle-схемі `inventory` не імпортує таблицю `orders`: колонка оголошується простим `text`, а FK живе в міграції (рядок SQL). Альтернатива — перенести `allocations` у `orders`, але це суперечить ADR-0004; рішення лишається за власником.
>
> — `data-model.md §Findings, F-2, verbatim` · full text: [data-model.md](../data-model.md)

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `order_id` | TEXT | NOT NULL, FK → `orders(id)` | **не** `order_items`: рядки складу переписуються, а звільнені розподіли мусять пережити це (AC-58) |
> | `released_at` | TEXT | NULL | NOT NULL = звільнено (скасування чи зміна складу); рядок не видаляється |
>
> — `data-model.md §Entities, allocations, abridged` · full text: [data-model.md](../data-model.md)

> Розподіл не видаляється при скасуванні чи зміні складу, а позначається як звільнений (`released_at`), тому «коли-небудь списували» дорівнює наявності будь-якого рядка розподілу чи ненульового «списано до системи» (AC-58)
>
> — `ADR-0004 §Decision outcome, abridged` · full text: [ADR-0004](../adr/0004-derive-batch-remaining-from-allocation-rows.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

Створюються `allocations` (міграція 04) і `payouts` (міграція 05). Повні колонки — у застейджених SQL:

- `docs/features/cooling-systems/migrations/04_create_allocations.up.sql` / `.down.sql`
- `docs/features/cooling-systems/migrations/05_create_payouts.up.sql` / `.down.sql`

Ключові колонки виплати:

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `order_id` | TEXT | NOT NULL, UNIQUE, FK → `orders(id)` | по одному рядку на замовлення |
> | `due_kop` | INTEGER | NOT NULL, CHECK `>= 0` | що належить: `orders.payout_kop`, якщо оплачено й не скасовано, інакше 0; для перенесених «як перенесено» (ADR-0006) |
> | `given_kop` | INTEGER | NOT NULL DEFAULT 0, CHECK `>= 0` | фактично віддана готівка; може перевищувати `due_kop` після скасування/зняття оплати — це і є борг Батька |
> | `is_given` | INTEGER | NOT NULL DEFAULT 0, CHECK IN (0, 1) | статус «віддано» |
>
> — `data-model.md §Entities, payouts, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

## Acceptance criteria

### AC-29 — happy path

> **Given** відправлене замовлення з комплектом, зібраним із трьох кулерів, контролера й блока живлення
> **When** Власник скасовує замовлення
> **Then** замовлення отримує стан «скасовано», три кулери, контролер і блок живлення повертаються в ті самі партії, звідки їх списано, чистий прибуток і виплата за замовленням стають нулем, а номер замовлення не видається повторно
>
> — `spec.md §5, AC-29, verbatim` · full text: [spec.md](../spec.md)

### AC-58 — domain invariant

> **Given** з партії коли-небудь списано хоча б одну штуку, навіть якщо потім замовлення скасовано й штуку повернено в партію
> **When** Користувач змінює ціну за штуку чи дату закупівлі цієї партії або намагається її видалити
> **Then** система блокує дію й пояснює, що партія вже використана в замовленнях, тому її ціну й дату закупівлі не можна змінити, а саму партію не можна видалити; для перенесеної партії «списано» означає різницю між початковою кількістю й залишком, записану в таблиці
>
> — `spec.md §5, AC-58, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Промотувати `04_create_allocations` → `migrations/0004_create_allocations.sql` і `05_create_payouts` → `migrations/0005_create_payouts.sql`; `.down.sql` поруч, поза журналом — `migrations/`.
- [ ] Описати `allocations` у `inventory.ts` із `order_id` як простим `text` без імпорту таблиці `orders` (FK лише в SQL, Finding F-2) — `src/shared/db/schema/inventory.ts`.
- [ ] Описати `payouts` — `src/shared/db/schema/payouts.ts`; реекспорт у `schema.ts`.
- [ ] Тести: апгрейд/даунгрейд; розподіл із `released_at` не видаляється каскадом; друга виплата на те саме замовлення відхилена; вставка розподілу з неіснуючим `order_id` відхилена (FK ввімкнені, T1) — `tests/migrations.test.ts`.
- [ ] Перевірити, що `npm run db:generate` не пропонує нових змін — `migrations/meta/`.

## Edge cases

| Case | Behaviour |
|---|---|
| Розподіл звільнено (`released_at` не NULL) | Рядок лишається; «коли-небудь списували» (AC-58) визначається наявністю рядка. |
| Друга виплата на те саме замовлення | Відхиляється `UNIQUE (order_id)`. |
| `given_kop` більше за `due_kop` | Дозволено схемою (це і є борг Батька після скасування чи зняття оплати, ADR-0006). |

## Definition of Done

- [ ] Міграції застосовуються й відкочуються на тимчасовому SQLite; `foreign_key_check` порожній.
- [ ] `inventory` не імпортує таблицю `orders` у Drizzle-схемі.
- [ ] `npm run db:generate` повідомляє, що змін немає.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
- [ ] `npm run lint` і `npx tsc --noEmit` чисті
