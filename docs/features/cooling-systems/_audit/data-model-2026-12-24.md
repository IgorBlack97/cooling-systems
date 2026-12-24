---
stage: data-model
slug: cooling-systems
date: "2026-12-24"
---

# Audit — data-model, cooling-systems, 2026-12-24

## Статус міграцій

Міграції **застейджені** в `docs/features/cooling-systems/migrations/`; у живе дерево `migrations/` вони ще не потрапили, їх переносить `implement`.

| Ordinal | Пара | Модуль | Таблиці |
|---|---|---|---|
| 01 | `01_create_auth.up.sql` / `.down.sql` | auth | `accounts`, `sessions`, `login_failures` |
| 02 | `02_create_inventory.up.sql` / `.down.sql` | inventory | `components`, `stores`, `batches`, `presets`, `preset_items` |
| 03 | `03_create_orders.up.sql` / `.down.sql` | orders | `order_sources`, `settings` (+ seed), `orders`, `order_items` |
| 04 | `04_create_allocations.up.sql` / `.down.sql` | inventory | `allocations` (FK на `orders`) |
| 05 | `05_create_payouts.up.sql` / `.down.sql` | payouts | `payouts` |

Порядок промоції: 01 → 05 (02 і 03 залежать одна від одної лише через `components`, 04 потребує 02 і 03, 05 потребує 03).

## Підказка для промоції

Живий каталог: `migrations/0000_init.sql`, журнал `meta/_journal.json` (drizzle-kit, SQLite, нумерація `NNNN_`). Наступний номер ≈ `0001`; реальний номер призначає `implement` у момент промоції. `drizzle-kit` не має `down`, тому `.down.sql` кладеться поруч поза журналом (Finding F-3 у `data-model.md`). Застейджені файли вже містять маркери `--> statement-breakpoint`.

## Конвенції

Репозиторій порожній (лише `0000_init`, `schema.ts` без таблиць), тому конвенції взято з архітектури (ADR-0003/0004/0005/0006, `CLAUDE.md`, sad §8) і підтверджено власником: `created_at` скрізь + `updated_at` на змінюваних; прості `CHECK` у межах одного рядка дозволені. Розбіжностей між архітектурою й репозиторієм немає.

## Self-check (4 обов'язкові)

Виконано на реальній SQLite (`node:sqlite`, `PRAGMA foreign_keys = ON`), скрипт у scratchpad.

| Перевірка | Результат |
|---|---|
| Назви відповідають конвенції (`snake_case`, `_kop`, `_dg`, `_hundredths`, `_at`, `_date`) | pass |
| Зворотність: `up` → `down` залишає 0 таблиць, повторний `up` проходить | pass (14 таблиць) |
| Ідемпотентність: повторний `up` без помилок; `foreign_key_check` порожній | pass |
| Індекс на кожен FK (автоперевірка по `pragma foreign_key_list` / `index_list`) | pass, жодного FK без індексу |
| Конвенції (без тригерів, CHECK лише в межах рядка) | pass |

Негативні випадки відхилено БД: дублікат активної назви (дозволена після архівації), `quantity = 0`, `consumed_before_import > initial_quantity`, неіснуючий FK, другий рядок `settings`, невідомий статус, дублікат `order_number`, друга виплата на замовлення. Дубль ТТН прийнято (AC-23). Запит FIFO використовує `idx_batches_component_fifo` без окремого сортування.

## Drift

Доменного шару ще немає (`src/shared/db/schema.ts` порожній, `src/modules/` без коду), тож `field-without-column` / `column-without-field` не застосовні. `_drift/` не створено.

## Відкриті пункти

- **F-1:** `src/shared/db/client.ts` не вмикає `PRAGMA foreign_keys = ON`; без цього FK моделі не діють. Зміна в коді (задача `layer: infra`).
- **F-2:** `allocations.order_id → orders(id)` — залежність `inventory → orders` у схемі проти ADR-0009; у Drizzle колонка проста, FK лише в SQL. Рішення власника.
- **F-3:** форма промоції `.down.sql` при drizzle-kit.
- **TBD-1…TBD-6:** див. `data-model.md`, «Findings і відкриті питання» (`store_id` перенесених партій, початкова ціна грама, дата замовлення, виведення блокування входу, граничний випадок ADR-0006, регістр назв довідників).

## Наступний етап

`/sdd:api cooling-systems`. Контракт змінюється лише формально: публічного JSON-API немає (ADR-0001 фічі), тож етап може лишитися мінімальним або бути пропущений за правилом маршруту.
