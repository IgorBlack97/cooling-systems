---
status: Draft
owner: "Igor Black"
reviewers: []
updated_at: "2027-01-02"
feature_size: "M"
---

# Data model — cooling-crm

## ER diagram

```mermaid
erDiagram
    orders ||--o{ order_parts : "contains"
    orders ||--o{ order_events : "history"
    orders ||--o| notification_cards : "shown by"
    batches |o..o{ order_parts : "copied into"
    batches ||--o{ batch_events : "history"
    orders |o--o{ batch_events : "took or returned"
    batches {
        bigint id PK
        enum kind
        varchar name
        varchar shop
        json tracking_numbers
        int quantity
        int remaining
        int correction
        enum price_mode
        decimal price_amount
        datetime received_at
        datetime written_off_at
        datetime created_at
        datetime updated_at
    }
    orders {
        bigint id PK
        char form_key UK
        enum status
        varchar ttn
        varchar kit_name
        varchar customer_name
        varchar phone
        enum source
        text comment
        int kit_count
        decimal weight_grams
        decimal sale_price
        decimal gram_price
        decimal tax_percent
        boolean tax_exempt
        decimal owner_fee_per_kit
        decimal extra_cost
        decimal cost_amount
        decimal after_tax_amount
        decimal margin_amount
        decimal contractor_auto_amount
        decimal contractor_manual_amount
        datetime paid_at
        datetime deleted_at
        datetime created_at
        datetime updated_at
    }
    order_parts {
        bigint id PK
        bigint order_id FK
        bigint batch_id
        enum kind
        varchar name
        varchar shop
        enum price_mode
        decimal price_amount
        int batch_quantity
        int quantity
        datetime returned_at
    }
    notification_cards {
        bigint id PK
        bigint order_id FK
        bigint message_id
        varchar sent_text
        boolean unconfirmed
        datetime failed_since
        datetime retry_at
        varchar error
        datetime lost_at
        datetime tried_order_updated_at
        datetime warning_dismissed_at
    }
    notification_sender {
        bigint id PK
        enum state
        varchar error
        bigint quiet_up_to_order_id
        varchar chat_id
    }
    order_events {
        bigint id PK
        bigint order_id FK
        enum kind
        varchar actor
        json changes
        datetime created_at
    }
    settings {
        bigint id PK
        decimal gram_price
        decimal tax_percent
        decimal owner_fee_per_kit
    }
    order_presets {
        bigint id PK
        varchar name
        decimal weight_grams
        int cooler_count
        int control_board_count
        int power_supply_count
        int plug_count
        int extension_cord_count
    }
```

Пунктирний зв'язок означає посилання без зовнішнього ключа. `notification_sender` і `settings` ні з чим не пов'язані; замовлення копіює ставки собі. Так само `order_presets`: замовлення копіює значення шаблону й не зберігає посилання на нього.

## Entities

Загальні правила: назви таблиць і колонок у `snake_case`, таблиці в множині; ID `BIGINT UNSIGNED AUTO_INCREMENT`; гроші `DECIMAL`; `created_at` і `updated_at` мають партії та замовлення; прості правила про числа продубльовані в `CHECK`; число з більшою кількістю десяткових знаків, ніж має колонка, застосунок відхиляє, а не округлює; текст у `utf8mb4` (типово для MySQL 8.4, пошук не залежить від регістру).

### `batches` (aggregate root, модуль `inventory`)

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | BIGINT UNSIGNED | PK, AUTO_INCREMENT | MySQL 8 не видає повторно ID видаленої партії |
| `kind` | ENUM | NOT NULL | `cooler`, `control_board`, `power_supply`, `plug`, `extension_cord` |
| `name` | VARCHAR(255) | NOT NULL | обов'язкова (AC-03) |
| `shop` | VARCHAR(255) | NULL | |
| `tracking_numbers` | JSON | NOT NULL, типово `[]` | масив трек-номерів посилок із цією партією, як їх ввели (AC-40); читається й пишеться лише разом із партією |
| `quantity` | INT UNSIGNED | NOT NULL, CHECK >= 1 | куплена кількість |
| `remaining` | INT | NOT NULL, CHECK >= 0 | залишок (ADR-0001) |
| `correction` | INT | NOT NULL DEFAULT 0 | сумарна різниця ручних виправлень, може бути від'ємною; позначка «виправлено вручну», коли не 0 |
| `price_mode` | ENUM | NOT NULL | яку ціну ввели останньою: `total` чи `unit` (AC-02) |
| `price_amount` | DECIMAL(12,2) | NOT NULL, CHECK >= 0 | введена ціна; друга рахується з неї та `quantity` |
| `received_at` | DATETIME | NULL | коли партія приїхала (AC-38); NULL — замовлена й ще в дорозі, замовлення з неї не беруть. День закупівлі — `created_at`. Міграція `20270101000004` вважає всі давніші партії отриманими в день додавання |
| `written_off_at` | DATETIME | NULL | коли партію списали (AC-36); `remaining` при цьому не змінюється, NULL — партія не списана |
| `created_at`, `updated_at` | DATETIME | NOT NULL | `updated_at` змінюється і тоді, коли замовлення бере чи повертає штуки |

Ціна за штуку не зберігається: `price_mode = 'total'` дає `price_amount / quantity` без округлення, інакше це сама `price_amount`. Статус рахується: є `written_off_at` — «списана», немає `received_at` — «в дорозі», інакше «активна» чи «використана» з `remaining` (`batchPlace` і `batchStatus` у `src/modules/inventory/domain/batch.ts`).

**Access patterns:** читання всіх партій (склад, форма замовлення); блокування за `id` (`SELECT ... FOR UPDATE`, за зростанням `id`). Досить первинного ключа.

### `batch_events` (частина партії, модуль `inventory`)

Історія партії (AC-37). Рядки лише додаються, у тій самій транзакції, що й сама зміна.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | BIGINT UNSIGNED | PK, AUTO_INCREMENT | порядок подій |
| `batch_id` | BIGINT UNSIGNED | NOT NULL, FK → `batches(id)` ON DELETE CASCADE | історія зникає з партією |
| `kind` | ENUM | NOT NULL | `created`, `edited`, `written_off`, `restored`, `taken`, `returned` |
| `actor` | VARCHAR(255) | NULL | як в `order_events` |
| `quantity` | INT | NULL | скільки штук куплено, списано, взято чи повернуто; NULL для `edited` |
| `order_id` | BIGINT UNSIGNED | NULL, FK → `orders(id)` | замовлення для `taken` і `returned` |
| `changes` | JSON | NULL | для `edited`: масив `{field, from, to}`; виправлений залишок — поле `remaining`, трек-номери — поле `trackingNumbers` (масиви), стан — поле `received` (`true` — отримана, `false` — в дорозі) |
| `created_at` | DATETIME | NOT NULL | |

Події взяття й повернення пише `moveStock` (`src/modules/inventory/data/order-parts.ts`), решту — дії партії. Для партій, створених раніше, міграція відновила додавання, взяття, повернення й списання без імені; взяття датоване створенням замовлення з нинішньою кількістю, а давні ручні зміни невідомі. Міграція `20270101000003` датувала 31.12.2026 усі списання, зроблені по 2027-01-01 включно, і в `batches`, і в останній події `written_off`.

### `orders` (aggregate root, модуль `orders`)

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | BIGINT UNSIGNED | PK, AUTO_INCREMENT | номер замовлення |
| `form_key` | CHAR(36) | NOT NULL, UNIQUE | одноразовий ключ форми проти подвійного збереження |
| `status` | ENUM | NOT NULL DEFAULT `accepted` | `accepted`, `shipped`, `done`, `cancelled` (міграція `20261225000009` замінила `in_progress`) |
| `ttn` | VARCHAR(64) | NOT NULL | повтор дозволений після підтвердження, тому не UNIQUE |
| `kit_name`, `customer_name` | VARCHAR(255) | NULL | |
| `phone` | VARCHAR(32) | NULL | |
| `source` | ENUM | NULL | `olx`, `shafa`, `viber`, `tg`, `mono`, `other` (AC-26) |
| `comment` | TEXT | NULL | |
| `kit_count` | INT UNSIGNED | NOT NULL, CHECK >= 1 | застосунок приймає не більше 1000: помилково введене велике число переповнило б суми |
| `weight_grams` | DECIMAL(10,2) | NOT NULL, CHECK >= 0 | вага, як її ввели в замовленні |
| `sale_price` | DECIMAL(12,2) | NOT NULL, CHECK >= 0 | |
| `gram_price` | DECIMAL(10,4) | NOT NULL, CHECK >= 0 | ставка цього замовлення |
| `tax_percent` | DECIMAL(5,2) | NOT NULL, CHECK 0..100 | ставка цього замовлення; лишається, коли ввімкнено «без податку» |
| `tax_exempt` | BOOLEAN | NOT NULL DEFAULT FALSE | «без податку»: діюча ставка 0 (AC-12) |
| `owner_fee_per_kit` | DECIMAL(12,2) | NOT NULL, CHECK >= 0 | ставка цього замовлення |
| `extra_cost` | DECIMAL(12,2) | NOT NULL DEFAULT 0, CHECK >= 0 | додаткові витрати, входять у собівартість (AC-34) |
| `cost_amount` | DECIMAL(12,2) | NOT NULL, CHECK >= 0 | собівартість |
| `after_tax_amount` | DECIMAL(12,2) | NOT NULL, CHECK >= 0 | продано після податку |
| `margin_amount` | DECIMAL(12,2) | NOT NULL | націнка, може бути від'ємною |
| `contractor_auto_amount` | DECIMAL(12,2) | NOT NULL | автоматична сума підряднику, може бути від'ємною |
| `contractor_manual_amount` | DECIMAL(12,2) | NULL | ручна сума; NULL означає «діє автоматична» |
| `paid_at` | DATETIME | NULL | коли позначено «виплачено підряднику» |
| `deleted_at` | DATETIME | NULL | м'яке видалення (AC-20) |
| `created_at`, `updated_at` | DATETIME | NOT NULL | |

Сума підряднику, що діє: `COALESCE(contractor_manual_amount, contractor_auto_amount)`. Суми пише лише сервер із доменної функції (ADR-0003 фічі).

**Access patterns:** борг; повтор ТТН; список і відбір «Видалені»; пошук за частиною ТТН чи імені.

### `order_parts` (частина замовлення; таблиця належить модулю `inventory`, ADR-0002 фічі)

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | BIGINT UNSIGNED | PK, AUTO_INCREMENT | |
| `order_id` | BIGINT UNSIGNED | NOT NULL, FK → `orders(id)` | замовлення ніколи не стираються |
| `batch_id` | BIGINT UNSIGNED | NOT NULL, без FK | партію можуть видалити після повернення всіх штук |
| `kind`, `name`, `shop` | як у `batches` | | копія на момент, коли партію додали в замовлення |
| `price_mode`, `price_amount` | як у `batches` | CHECK >= 0 | копія для точної ціни за штуку |
| `batch_quantity` | INT UNSIGNED | NOT NULL, CHECK >= 1 | копія `batches.quantity`, дільник для `total` |
| `quantity` | INT UNSIGNED | NOT NULL, CHECK >= 1 | скільки штук узяло замовлення |
| `returned_at` | DATETIME | NULL | заповнюється під час скасування чи видалення |

Один рядок на пару «замовлення + партія». Під час зміни замовлення наявний рядок зберігає свою копію й міняє лише `quantity`; прибрана партія означає видалення рядка з поверненням штук. Скасування й видалення замовлення рядки не стирають, а ставлять `returned_at`.

### `order_events` (частина замовлення, модуль `orders`)

Історія замовлення (AC-35). Рядки лише додаються, у тій самій транзакції, що й сама зміна.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | BIGINT UNSIGNED | PK, AUTO_INCREMENT | порядок подій |
| `order_id` | BIGINT UNSIGNED | NOT NULL, FK → `orders(id)` | замовлення ніколи не стираються |
| `kind` | ENUM | NOT NULL | `created`, `edited`, `status`, `paid`, `unpaid`, `cancelled`, `deleted` |
| `actor` | VARCHAR(255) | NULL | ім'я користувача на момент дії, а без нього логін; NULL — без входу або подія з міграції |
| `changes` | JSON | NULL | для `edited` і `status`: масив `{field, from, to}`; для запчастин `field = "part"` ще `kind` і `name` |
| `created_at` | DATETIME | NOT NULL | |

Подію визначає `describeChange` (`src/modules/orders/domain/history.ts`): `changeOrder` порівнює замовлення до і після дії. Нове поле форми треба додати і в `FIELDS` там само. Статистика бере звідси дні відправлення й виконання: у події `status` перша зміна має `field = "status"` і новий стан у `to`. Міграція `20261231000001` дала давнім замовленням події створення, виплати й видалення з відомим часом, без імені.

### `settings` (aggregate root, модуль `settings`)

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | BIGINT UNSIGNED | PK, CHECK = 1 | один рядок; без AUTO_INCREMENT |
| `gram_price` | DECIMAL(10,4) | NOT NULL, CHECK >= 0 | |
| `tax_percent` | DECIMAL(5,2) | NOT NULL, CHECK 0..100 | |
| `owner_fee_per_kit` | DECIMAL(12,2) | NOT NULL, CHECK >= 0 | |

Початковий рядок: 0,60 грн, 7%, 100 грн (приклад AC-07).

### `order_presets` (aggregate root, модуль `presets`)

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | BIGINT UNSIGNED | PK, AUTO_INCREMENT | |
| `name` | VARCHAR(255) | NOT NULL | стає назвою комплекту в замовленні |
| `weight_grams` | DECIMAL(10,2) | NOT NULL, CHECK >= 0 | на один комплект |
| `cooler_count`, `control_board_count`, `power_supply_count`, `plug_count`, `extension_cord_count` | INT UNSIGNED | NOT NULL | на один комплект; 0 — вид не потрібен; `plug_count` і `extension_cord_count` мають DEFAULT 0 |

### `notification_cards` (aggregate root, модуль `notifications`)

Стан Картки замовлення: не більше одного рядка на замовлення. Рядок з'являється перед першою спробою надіслати картку (або разом із загальним збоєм, коли картка чекає).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | BIGINT UNSIGNED | PK, AUTO_INCREMENT | |
| `order_id` | BIGINT UNSIGNED | NOT NULL, UNIQUE, FK → `orders(id)` | замовлення ніколи не стираються |
| `message_id` | BIGINT UNSIGNED | NULL | номер повідомлення в Telegram; NULL — картку ще не прийнято |
| `sent_text` | VARCHAR(1024) | NULL | останній прийнятий текст; назва (255) і ТТН (64) з підписами вміщаються |
| `unconfirmed` | BOOLEAN | NOT NULL DEFAULT FALSE | запит (надсилання чи редагування) почато, успіху ще не записано (AC-04) |
| `failed_since` | DATETIME | NULL | перша невдала спроба; понад 15 хвилин — відставання (AC-10) |
| `retry_at` | DATETIME | NULL | відкладення лише цієї картки (AC-09) |
| `error` | VARCHAR(255) | NULL | причина відставання, без ключа бота |
| `lost_at` | DATETIME | NULL | картка втрачена (AC-11) |
| `tried_order_updated_at` | DATETIME | NULL | `orders.updated_at` під час останньої спроби по втраченій картці |
| `warning_dismissed_at` | DATETIME | NULL | попередження прибране для всіх |

**Access patterns:** читання разом з усіма замовленнями; зміна за `order_id`; читання всіх рядків для попереджень.

### `notification_sender` (aggregate root, модуль `notifications`)

Один рядок з `id = 1`, як `settings`.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | BIGINT UNSIGNED | PK, CHECK = 1 | без AUTO_INCREMENT |
| `state` | ENUM | NOT NULL DEFAULT `off` | `off`, `on`, `bad_settings`, `group_unavailable` |
| `error` | VARCHAR(255) | NULL | причина для попередження, без ключа бота (AC-11b, AC-12) |
| `quiet_up_to_order_id` | BIGINT UNSIGNED | NOT NULL DEFAULT 0 | межа тихих карток: `id` не більше неї надсилаються без звуку; без FK, 0 — межі немає |
| `chat_id` | VARCHAR(64) | NULL | остання група, яка прийняла картку; рядком, як у налаштуваннях. NULL — ще жодна не прийняла; так само після зміни групи, доки нова не прийме першу картку |

Правила запису в ці дві таблиці — у [моделі даних telegram-order-notifications](../telegram-order-notifications/data-model.md).

## Indexes

| Index | Columns | Query it serves |
|---|---|---|
| `uq_orders_form_key` | `orders(form_key)` | чи вже записане замовлення з цим ключем форми |
| `idx_orders_ttn` | `orders(ttn)` | не використовується: перевірка повтору порівнює ТТН без пробілів будь-якого виду (AC-11), тому переглядає всі замовлення |
| `idx_orders_deleted_paid` | `orders(deleted_at, paid_at)` | борг: невидалені, невиплачені, нескасовані (AC-21); відбір «Видалені» |
| `uq_order_parts_order_batch` | `order_parts(order_id, batch_id)` | частини одного замовлення; індекс зовнішнього ключа |
| `idx_order_parts_batch_returned` | `order_parts(batch_id, returned_at)` | скільки штук із партії взято чинними замовленнями (AC-06) |
| `idx_order_events_order` | `order_events(order_id, id)` | історія одного замовлення; індекс зовнішнього ключа |
| `idx_batch_events_batch` | `batch_events(batch_id, id)` | історія однієї партії; індекс зовнішнього ключа |
| `fk_batch_events_order` | `batch_events(order_id)` | створений MySQL для зовнішнього ключа |
| `uq_notification_cards_order` | `notification_cards(order_id)` | з'єднання карток із замовленнями; не більше однієї картки на замовлення |

Пошук за частиною ТТН чи імені (`LIKE '%…%'`) звичайний індекс не прискорює; на 2000 замовлень повного перегляду досить.

## Implementation notes

- [Статистика](../statistics/README.md) читає всі невидалені замовлення, чинні частини й партії і рахує в застосунку, а не в SQL. Швидкість на великій кількості замовлень не виміряна.
- `DATETIME` отримує час сесії MySQL (у контейнері це UTC), а `mysql2` типово читає його як місцевий. У `src/shared/db/pool.ts` треба задати `timezone: "Z"`, інакше дати в інтерфейсі зсунуться. У Workbench дати видно в UTC.
- Скасування (AC-18) записує 0 у `sale_price`, `extra_cost`, `cost_amount`, `after_tax_amount`, `margin_amount`, `contractor_auto_amount` і NULL у `contractor_manual_amount`; вага та ставки лишаються.

## Test fixtures

Будуються в тестах, не в міграціях; лише вигадані дані.

- `makeBatch(overrides)` — отримана партія «Cooler 92», 40 шт, загальна ціна 5213.00.
- `makeOrder(overrides)` — замовлення з ТТН `TEST-1`, без клієнта, ставки й суми з AC-07.
- `makeOrderPart(orderId, batchId, overrides)` — штуки, які замовлення взяло з партії.
