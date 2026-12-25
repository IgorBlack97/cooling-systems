---
status: Draft
owner: "Igor Black"
reviewers: ["Tech Lead"]
updated_at: "2026-12-24"
feature_size: "XL"
---

# Data model — cooling-systems

> Джерела: `spec.md` §5 (AC), `sad.md` §5 (модулі) і §6 (потоки 1–14), ADR-0004 (залишок із розподілів), ADR-0005 (гроші знімками), ADR-0006 (`due` / `given`), ADR-0003 фічі (акаунти й сесії), `docs/adr/0003` (SQLite + Drizzle), `CLAUDE.md` (UUIDv7, копійки, без тригерів).
> Міграції лежать **у стадії** `docs/features/cooling-systems/migrations/`; у живий `migrations/` їх переносить `implement`.

## Conventions (виведені з архітектури, підтверджені власником 2026-12-24)

| Тема | Рішення | Звідки |
|---|---|---|
| Назви | `snake_case`, таблиці у множині; гроші `*_kop` (цілі копійки), вага `*_dg` (десяті грама), коефіцієнт `*_hundredths` (соті), дати `*_date`, моменти `*_at` | ADR-0004/0005/0006 (`due_kop`, `released_at`, `purchase_date`) |
| PK | `id TEXT` — UUIDv7, генерує застосунок; номер замовлення — окреме поле `order_number` | `CLAUDE.md`, sad §8 |
| Час | момент `*_at` — ISO-8601 UTC рядок; дата `*_date` — `YYYY-MM-DD` (за `Europe/Kyiv`); значень за замовчуванням у БД для часу немає, їх ставить застосунок | sad §8 |
| Службові колонки | `created_at` скрізь; `updated_at` лише на змінюваних рядках; журнальні таблиці (`allocations`, `sessions`, `login_failures`) без `updated_at` | відповідь власника |
| Видалення | довідники й компоненти не видаляються, якщо використані: `archived_at`; партії без історії й будь-які пресети видаляються фізично (замовлення зберігають власну копію складу й на пресет не посилаються, AC-64); замовлення не видаляються (скасування — `cancelled_at`) | spec AC-58, AC-62…AC-64, CONTEXT |
| Обмеження | `NOT NULL`, `UNIQUE`, `FOREIGN KEY` + прості `CHECK` лише в межах одного рядка (діапазони, переліки); жодних тригерів і `CHECK` між таблицями | відповідь власника, ADR-0004, `CLAUDE.md` |
| Типи | `TEXT` без довжини (SQLite її не контролює; меж довжини spec не називає); булеве — `INTEGER` 0/1 із `CHECK` | ADR-0003 |
| Внутрішні FK | `PRAGMA foreign_keys = ON` потрібен на кожному з'єднанні (див. Findings) | SQLite |

## Aggregate roots

| Aggregate (root) | Модуль | Таблиці |
|---|---|---|
| `accounts` | auth | `accounts`, `sessions`, `login_failures`, `login_locks` (обидві за нормалізованим логіном, без FK) |
| `components` | inventory | `components` |
| `batches` | inventory | `batches`, `allocations` |
| `presets` | inventory | `presets`, `preset_items` |
| `stores` | inventory | `stores` |
| `orders` | orders | `orders`, `order_items` |
| `order_sources` | orders | `order_sources` |
| `settings` | orders | `settings` (один рядок) |
| `payouts` | payouts | `payouts` (по одному на замовлення) |

`dashboard` і `import` власних таблиць не мають: перший лише читає, другий пише в таблиці інших модулів через їхній `app`.

## ER diagram

```mermaid
erDiagram
    accounts ||--o{ sessions : opens
    components ||--o{ batches : bought_as
    stores ||--o{ batches : sold_by
    components ||--o{ preset_items : listed_in
    presets ||--o{ preset_items : contains
    components ||--o{ order_items : used_in
    order_sources ||--o{ orders : brings
    orders ||--o{ order_items : has
    orders ||--o{ allocations : takes
    batches ||--o{ allocations : supplies
    orders ||--o| payouts : pays

    accounts {
        text id PK
        text login UK
        text password_hash
        text created_at
        text updated_at
    }
    sessions {
        text id PK
        text account_id FK
        text token_hash UK
        text last_active_at
        text created_at
    }
    login_failures {
        text id PK
        text login
        text failed_at
        integer settled
    }
    login_locks {
        text login PK
        text blocked_until
    }
    components {
        text id PK
        text name
        integer low_stock_threshold
        text archived_at
        text created_at
        text updated_at
    }
    stores {
        text id PK
        text name
        text archived_at
        text created_at
        text updated_at
    }
    batches {
        text id PK
        text component_id FK
        text store_id FK
        text purchase_date
        integer initial_quantity
        integer unit_price_kop
        integer consumed_before_import
        text created_at
        text updated_at
    }
    presets {
        text id PK
        text name
        text archived_at
        text created_at
        text updated_at
    }
    preset_items {
        text id PK
        text preset_id FK
        text component_id FK
        integer quantity
    }
    order_sources {
        text id PK
        text name
        text archived_at
        text created_at
        text updated_at
    }
    settings {
        integer id PK
        integer tax_coeff_hundredths
        integer price_per_gram_kop
        text updated_at
    }
    orders {
        text id PK
        integer order_number UK
        text origin
        text source_id FK
        text customer_name
        text title
        text tracking_number
        text payment_status
        text delivery_status
        text cancelled_at
        integer loss_kop
        integer sale_amount_kop
        integer tax_exempt
        integer tax_coeff_hundredths
        integer price_per_gram_kop
        integer print_weight_dg
        integer print_cost_kop
        integer cost_kop
        integer net_profit_kop
        integer payout_kop
        text created_at
        text updated_at
    }
    order_items {
        text id PK
        text order_id FK
        text component_id FK
        integer quantity
    }
    allocations {
        text id PK
        text order_id FK
        text batch_id FK
        integer quantity
        integer unit_price_kop
        text released_at
        text created_at
    }
    payouts {
        text id PK
        text order_id FK
        integer due_kop
        integer given_kop
        integer last_given_kop
        integer is_given
        text given_at
        text created_at
        text updated_at
    }
```

## Entities

### Aggregate: auth

#### `accounts`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT | PK, UUIDv7 | |
| `login` | TEXT | NOT NULL, UNIQUE | нормалізований (нижній регістр, без пробілів по краях) застосунком |
| `password_hash` | TEXT | NOT NULL | scrypt; параметри зберігаються разом із хешем (ADR-0003) |
| `created_at` | TEXT | NOT NULL | |
| `updated_at` | TEXT | NOT NULL | зміна пароля |

**Aggregate root:** root. Рівно два рядки, створює Власник скриптом розгортання; seed у міграції немає (пароль у репозиторії неприпустимий).
**Access patterns:** вхід за логіном → UNIQUE `login`.

#### `sessions`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT | PK, UUIDv7 | |
| `account_id` | TEXT | NOT NULL, FK → `accounts(id)` ON DELETE CASCADE | |
| `token_hash` | TEXT | NOT NULL, UNIQUE | SHA-256 від токена; сам токен не зберігається |
| `last_active_at` | TEXT | NOT NULL | термін 30 днів від останньої активності (ADR-0003) |
| `created_at` | TEXT | NOT NULL | |

**Aggregate root:** `accounts`.
**Access patterns:** перевірка сесії на кожній сторінці й дії → UNIQUE `token_hash`; «вийти» / зміна пароля відкликають усі сесії акаунта → `idx_sessions_account_id`.

#### `login_failures`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT | PK, UUIDv7 | |
| `login` | TEXT | NOT NULL | нормалізований логін, **без FK**: рахується й для неіснуючих логінів (AC-03, не розкриває наявність акаунта) |
| `failed_at` | TEXT | NOT NULL | |
| `settled` | INTEGER | NOT NULL DEFAULT 1 | 0, поки пароль ще перевіряється (спроба бронюється до перевірки), 1 після невдачі; до блоку рахуються лише завершені невдачі (міграція 0009) |

**Aggregate root:** root (журнал).
**Access patterns:** кількість невдач за логіном у вікні 15 хв; прибирання старих записів → `idx_login_failures_login_failed_at`.
**Примітка:** спроба резервується рядком (`settled = 0`) до перевірки пароля, при невдачі стає `settled = 1`, при успіху видаляється в тій самій транзакції, що створює сесію; правильна спроба, яка йде паралельно з дев'ятьма хибними, блок не ставить; десята невдача в вікні 15 хв створює `login_locks` і прибирає рядки невдач цього логіна (див. TBD-4).

#### `login_locks`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `login` | TEXT | PK | нормалізований логін, **без FK** (як `login_failures`) |
| `blocked_until` | TEXT | NOT NULL | десята невдача + 15 хв (AC-03) |

**Aggregate root:** root. **Access patterns:** перевірка блоку за логіном → PK; прострочені блоки (також невідомих логінів) прибирає наступна спроба входу. Міграція `0006_create_login_locks` (review-2026-12-25 G4).

### Aggregate: inventory

#### `components`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT | PK, UUIDv7 | |
| `name` | TEXT | NOT NULL | унікальна серед активних, див. частковий індекс |
| `low_stock_threshold` | INTEGER | NULL, CHECK `>= 0` | поріг «закінчується» (AC-35, AC-38); NULL — порога немає, до списку не потрапляє |
| `archived_at` | TEXT | NULL | AC-63, AC-74 |
| `created_at` | TEXT | NOT NULL | |
| `updated_at` | TEXT | NOT NULL | |

**Aggregate root:** root.
**Access patterns:** унікальність активної назви (AC-62) → `uq_components_active_name`.

#### `stores`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT | PK, UUIDv7 | |
| `name` | TEXT | NOT NULL | унікальна серед активних |
| `archived_at` | TEXT | NULL | |
| `created_at` | TEXT | NOT NULL | |
| `updated_at` | TEXT | NOT NULL | |

**Aggregate root:** root. **Access patterns:** `uq_stores_active_name`.

#### `batches`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT | PK, UUIDv7 | другий ключ порядку FIFO |
| `component_id` | TEXT | NOT NULL, FK → `components(id)` | |
| `store_id` | TEXT | NULL, FK → `stores(id)` | нова партія вимагає магазин (`domain`); NULL лише для перенесених, якщо в таблиці його немає (TBD-1) |
| `purchase_date` | TEXT | NOT NULL | `YYYY-MM-DD`, за замовчуванням «сьогодні» вставляє застосунок |
| `initial_quantity` | INTEGER | NOT NULL, CHECK `> 0` | AC-06 |
| `unit_price_kop` | INTEGER | NOT NULL, CHECK `>= 0` | AC-06; після першого розподілу не змінюється (`domain`, AC-58) |
| `consumed_before_import` | INTEGER | NOT NULL DEFAULT 0, CHECK `>= 0 AND <= initial_quantity` | «списано до системи» лише для перенесених (ADR-0004, AC-58 для перенесених) |
| `created_at` | TEXT | NOT NULL | |
| `updated_at` | TEXT | NOT NULL | |

**Aggregate root:** root (власник `allocations`).
**Залишок** = `initial_quantity − consumed_before_import − SUM(active allocations.quantity)`; зберігається **не** (ADR-0004).
**Access patterns:** партії компонента в порядку FIFO (потоки 1, 4, 5, 10) → `idx_batches_component_fifo`; використання магазину (потік 12) → `idx_batches_store_id`.

#### `presets` / `preset_items`

`presets`: `id` TEXT PK, `name` TEXT NOT NULL (унікальна серед активних), `archived_at` TEXT NULL, `created_at`, `updated_at` TEXT NOT NULL.

`preset_items`:

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT | PK, UUIDv7 | |
| `preset_id` | TEXT | NOT NULL, FK → `presets(id)` ON DELETE CASCADE | |
| `component_id` | TEXT | NOT NULL, FK → `components(id)` | |
| `quantity` | INTEGER | NOT NULL, CHECK `> 0` | |
| | | UNIQUE (`preset_id`, `component_id`) | один компонент один раз у пресеті |

**Aggregate root:** `presets` (власник `preset_items`).
**Access patterns:** склад пресета й підрахунок комплектів на панелі (потік 10) → UNIQUE `(preset_id, component_id)`; «компонент у неархівованому пресеті» (AC-63) → `idx_preset_items_component_id`; унікальність назви → `uq_presets_active_name`.
**Примітка:** замовлення не посилається на пресет (CONTEXT: пов'язаності не лишається, AC-16).

### Aggregate: orders

#### `order_sources`

Ті самі колонки, що `stores`: `id`, `name` (унікальна серед активних), `archived_at`, `created_at`, `updated_at`. **Access patterns:** `uq_order_sources_active_name`.

#### `settings`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | INTEGER | PK, CHECK `id = 1` | один рядок |
| `tax_coeff_hundredths` | INTEGER | NOT NULL, CHECK `BETWEEN 1 AND 100` | 93 = 0,93; > 0 і ≤ 1, два знаки (AC-48) |
| `price_per_gram_kop` | INTEGER | NOT NULL, CHECK `>= 0` | AC-48 |
| `updated_at` | TEXT | NOT NULL | |

**Aggregate root:** root. Seed — рядок за замовчуванням (коефіцієнт 93, ціна грама 0, TBD-2); діє лише на нові замовлення (AC-47).

#### `orders`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT | PK, UUIDv7 | |
| `order_number` | INTEGER | NOT NULL, UNIQUE, CHECK `> 0` | найбільший виданий + 1 в одній транзакції; номер не повторюється (замовлення не видаляються) |
| `origin` | TEXT | NOT NULL DEFAULT 'system', CHECK IN (`system`, `imported`) | `imported` не перераховується й не скасовується (ADR-0005, AC-52) |
| `source_id` | TEXT | NOT NULL, FK → `order_sources(id)` | AC-09 |
| `customer_name` | TEXT | NULL | ім'я клієнта, необов'язкове; телефону й адреси немає (spec §6.1) |
| `title` | TEXT | NULL | назва замовлення з таблиці (колонка `Назва`); лише в перенесених, на картці читається як є (міграція 0007, `import-mapping.md`) |
| `tracking_number` | TEXT | NULL | ТТН, не унікальна (AC-23) |
| `payment_status` | TEXT | NOT NULL DEFAULT 'unpaid', CHECK IN (`unpaid`, `paid`) | |
| `delivery_status` | TEXT | NOT NULL DEFAULT 'not_shipped', CHECK IN (`not_shipped`, `shipped`, `received`) | |
| `cancelled_at` | TEXT | NULL | NOT NULL = скасовано; не окремий статус доставки (CONTEXT) |
| `loss_kop` | INTEGER | NULL, CHECK `>= 0` | збиток скасованого; «лише для скасованого» тримає `domain` |
| `sale_amount_kop` | INTEGER | NOT NULL, CHECK `>= 0` | |
| `tax_exempt` | INTEGER | NOT NULL DEFAULT 0, CHECK IN (0, 1) | позначка «без податку»; коефіцієнт нижче зберігається завжди, щоб зняття позначки повернуло його (AC-57) |
| `tax_coeff_hundredths` | INTEGER | NOT NULL, CHECK `BETWEEN 1 AND 100` | знімок на момент створення |
| `price_per_gram_kop` | INTEGER | NOT NULL, CHECK `>= 0` | знімок |
| `print_weight_dg` | INTEGER | NOT NULL, CHECK `>= 0` | десяті грама (1205 = 120,5 г) |
| `print_cost_kop` | INTEGER | NOT NULL, CHECK `>= 0` | вага × ціна грама / 10, половина вгору |
| `cost_kop` | INTEGER | NOT NULL, CHECK `>= 0` | собівартість: розподіли + друк |
| `net_profit_kop` | INTEGER | NOT NULL | може бути від'ємним (збиткове замовлення); 0 для скасованого (AC-29) |
| `payout_kop` | INTEGER | NOT NULL, CHECK `>= 0` | `max(0, прибуток − 10 000)`, 0 для скасованого |
| `created_at` | TEXT | NOT NULL | для перенесених — дата створення запису, не дата продажу (TBD-3) |
| `updated_at` | TEXT | NOT NULL | |

**Aggregate root:** root (власник `order_items`; `allocations` і `payouts` посилаються на нього з інших модулів).
**Access patterns:** номер замовлення (список, картка, наступний номер) → UNIQUE `order_number`; усі замовлення за ТТН (AC-23) → `idx_orders_tracking_number`; «джерело використане» (потік 12) → `idx_orders_source_id`; панель «Продано» — `SUM(sale_amount_kop) WHERE cancelled_at IS NULL` по ≤ 2 000 рядків без окремого індексу.
**Примітка:** для `origin = 'imported'` поля друку (`print_weight_dg`, `print_cost_kop`, `price_per_gram_kop`) беруться з Excel або лишаються 0 («як перенесено», ADR-0005).

#### `order_items`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT | PK, UUIDv7 | |
| `order_id` | TEXT | NOT NULL, FK → `orders(id)` ON DELETE CASCADE | |
| `component_id` | TEXT | NOT NULL, FK → `components(id)` | |
| `quantity` | INTEGER | NOT NULL, CHECK `> 0` | |
| | | UNIQUE (`order_id`, `component_id`) | |

**Aggregate root:** `orders`. Копія складу комплекту на момент створення; зміна пресета її не чіпає (AC-16). При зміні складу до відправлення (AC-21, AC-68) рядки переписує `orders`, а розподіли попереднього складу звільняються, а не видаляються. У перенесених замовлень рядків може не бути.
**Access patterns:** склад замовлення → UNIQUE `(order_id, component_id)`; «компонент використаний у замовленнях» (потік 12) → `idx_order_items_component_id`.

### Aggregate: inventory (розподіли)

#### `allocations`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT | PK, UUIDv7 | |
| `order_id` | TEXT | NOT NULL, FK → `orders(id)` | **не** `order_items`: рядки складу переписуються, а звільнені розподіли мусять пережити це (AC-58) |
| `batch_id` | TEXT | NOT NULL, FK → `batches(id)` | |
| `quantity` | INTEGER | NOT NULL, CHECK `> 0` | |
| `unit_price_kop` | INTEGER | NOT NULL, CHECK `>= 0` | знімок ціни партії на момент розподілу (ADR-0004) |
| `released_at` | TEXT | NULL | NOT NULL = звільнено (скасування чи зміна складу); рядок не видаляється |
| `created_at` | TEXT | NOT NULL | |

**Aggregate root:** `batches`.
**Інваріанти (тримає `domain`, не БД, ADR-0004):** залишок партії ≥ 0; «закуплено = списано + залишок».
**Access patterns:** залишок і «чи були розподіли» за партією (потоки 1, 4, 5, 10) → `idx_allocations_batch_active`; розподіли замовлення для звільнення (потоки 2, 6) → `idx_allocations_order_id`.
**Cross-module FK:** `order_id` посилається на таблицю `orders` іншого модуля; на рівні БД це нормально, на рівні коду `inventory` не імпортує `orders` (див. Findings).

### Aggregate: payouts

#### `payouts`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | TEXT | PK, UUIDv7 | |
| `order_id` | TEXT | NOT NULL, UNIQUE, FK → `orders(id)` | по одному рядку на замовлення |
| `due_kop` | INTEGER | NOT NULL, CHECK `>= 0` | що належить: `orders.payout_kop`, якщо оплачено й не скасовано, інакше 0; для перенесених «як перенесено» (ADR-0006) |
| `given_kop` | INTEGER | NOT NULL DEFAULT 0, CHECK `>= 0` | фактично віддана готівка; може перевищувати `due_kop` після скасування/зняття оплати — це і є борг Батька |
| `last_given_kop` | INTEGER | NOT NULL DEFAULT 0 | готівка, яку додала остання відмітка «віддано»; «Зняти відмітку» віднімає від `given_kop` лише її (ADR-0006, міграція 0008; для вже відмічених рядків дорівнює `given_kop`) |
| `is_given` | INTEGER | NOT NULL DEFAULT 0, CHECK IN (0, 1) | статус «віддано» |
| `given_at` | TEXT | NULL | момент відмітки «віддано» |
| `created_at` | TEXT | NOT NULL | |
| `updated_at` | TEXT | NOT NULL | |

**Aggregate root:** root.
**Баланс Батька** = `SUM(due_kop) − SUM(given_kop)`, не зберігається (ADR-0006). `orders.payout_kop` і `payouts.due_kop` — різні числа: перше розраховане за формулою завжди, друге — те, що належить зараз.
**Access patterns:** виплата за замовленням (потоки 6, 7, 8) → UNIQUE `order_id`; баланс і список виплат — агрегати по ≤ 2 000 рядків без окремого індексу.

## Indexes

| Index | Table / columns | Query it serves |
|---|---|---|
| `idx_batches_component_fifo` | `batches (component_id, purchase_date, id)` | потоки 1, 4, 5: партії компонента від найстарішої (дата, далі UUIDv7); панель, потік 10 |
| `idx_batches_store_id` | `batches (store_id)` | FK; потік 12: «магазин уже використаний» |
| `idx_allocations_batch_active` | `allocations (batch_id, released_at)` | залишок партії (сума активних розподілів) і «коли-небудь списували» (AC-58), потоки 1, 4, 5, 10 |
| `idx_allocations_order_id` | `allocations (order_id)` | FK; потоки 2, 6: знайти розподіли замовлення, щоб звільнити |
| `idx_preset_items_component_id` | `preset_items (component_id)` | FK; потік 12: компонент у неархівованому пресеті (AC-63) |
| `idx_order_items_component_id` | `order_items (component_id)` | FK; потік 12: компонент використаний у замовленнях |
| `idx_orders_source_id` | `orders (source_id)` | FK; потік 12: джерело використане |
| `idx_orders_tracking_number` | `orders (tracking_number)` WHERE `tracking_number IS NOT NULL` | AC-23: усі замовлення за ТТН |
| `idx_sessions_account_id` | `sessions (account_id)` | FK; відкликання сесій акаунта |
| `idx_login_failures_login_failed_at` | `login_failures (login, failed_at)` | потік 3: невдачі за логіном у вікні 15 хв, прибирання старих |
| `uq_components_active_name` | UNIQUE `components (name)` WHERE `archived_at IS NULL` | AC-62: унікальність назви серед активних |
| `uq_stores_active_name` | UNIQUE `stores (name)` WHERE `archived_at IS NULL` | AC-62 |
| `uq_presets_active_name` | UNIQUE `presets (name)` WHERE `archived_at IS NULL` | AC-62 |
| `uq_order_sources_active_name` | UNIQUE `order_sources (name)` WHERE `archived_at IS NULL` | AC-62 |

Індекси, що випливають із `UNIQUE` (`accounts.login`, `sessions.token_hash`, `orders.order_number`, `payouts.order_id`, `preset_items (preset_id, component_id)`, `order_items (order_id, component_id)`), окремо не створюються. Індексів «про всяк випадок» немає: суми панелі й баланс — агрегати по ≤ 2 000 замовленнях і ≤ 500 партіях (spec §6); якщо p95 панелі перевищить 2 000 мс, індекси додаються за виміром.

## Seeds

1. **Bootstrap** — `settings`: рядок `id = 1` (коефіцієнт 93, ціна грама 0) з `ON CONFLICT DO NOTHING`, у міграції 03. Акаунтів у міграціях немає.
2. **Lookup** — немає: джерела, магазини, компоненти й пресети вносить Власник (або перенесення з Excel).
3. **Test fixtures** — нижче, не в міграціях.

## Test fixtures

Фабрики в `tests/` (функції, що створюють рядки через `infra` на тимчасовій SQLite, як у наявному підході Vitest; PII — лише `example.test`):

- `makeAccount({ login })` — акаунт із тестовим хешем пароля (логін на кшталт `owner@example.test`).
- `makeComponent({ name, threshold })`, `makeStore`, `makeOrderSource`, `makePreset({ items })`.
- `makeBatch({ component, purchaseDate, quantity, unitPriceKop })` — партія; `makeImportedBatch({ consumedBeforeImport })`.
- `makeOrder({ origin, items, saleAmountKop })` — замовлення з розподілами за FIFO; `makeImportedOrder()` — без розподілів.
- `makePayout({ order, dueKop, givenKop })`.
- `assertBatchInvariant(db)` — перевіряє «закуплено = списано + залишок» для кожної партії (ціль 1, ADR-0004).

## Findings і відкриті питання

- **Finding F-1 (код):** `src/shared/db/client.ts` вмикає лише `journal_mode = WAL`; без `pragma("foreign_keys = ON")` усі FK цієї моделі в SQLite не діють. Це змінюється в коді, не в міграції: додати в задачу `layer: infra` (scaffold/implement).
- **Finding F-2 (міжмодульний FK):** `allocations.order_id → orders(id)` — залежність `inventory → orders` на рівні схеми, а ADR-0009 дозволяє лише `orders → inventory`. У Drizzle-схемі `inventory` не імпортує таблицю `orders`: колонка оголошується простим `text`, а FK живе в міграції (рядок SQL). Альтернатива — перенести `allocations` у `orders`, але це суперечить ADR-0004; рішення лишається за власником.
- **Finding F-3 (drizzle-kit і down):** `drizzle-kit` генерує лише прямі міграції (`NNNN_name.sql` + `meta/_journal.json`) і не знає `.down.sql`. Застейджені пари переносяться так: `.up.sql` → `migrations/NNNN_<name>.sql` (+ запис у журналі), `.down.sql` → поруч як `NNNN_<name>.down.sql` поза журналом. Рішення про форму промоції ухвалює `implement`.
- **TBD-1:** `batches.store_id` NULL допускається лише для перенесених партій без магазину в Excel; уточнити за звітом перенесення (spec §8, AC-41).
- **TBD-2:** початкова ціна грама в `settings` — 0 (власник вносить у налаштуваннях); коефіцієнт 93 за spec.
- **TBD-3:** дата замовлення. Spec не називає поля «дата замовлення»; `created_at` для перенесених — момент перенесення. Якщо Excel має дату продажу, потрібна колонка `ordered_on` (міграція-доповнення).
- **TBD-4 (закрито, review-2026-12-25 G4):** блок триває рівно 15 хв від десятої невдачі; для цього додано `login_locks(login, blocked_until)` (міграція 0006).
- **TBD-5 (ADR-0006, §11) — закрито 2026-12-25 (review R3):** зняття «віддано» відкочує лише останню відмітку; для цього `payouts.last_given_kop` (міграція `0008_add_payout_last_given`, зворотна, із заповненням для вже відмічених рядків).
- **TBD-6:** регістр назв довідників (`Кулер` / `кулер`): частковий унікальний індекс порівнює точно; нормалізацію (trim) робить `app`, ігнорування регістра для кирилиці SQLite `NOCASE` не вміє.
