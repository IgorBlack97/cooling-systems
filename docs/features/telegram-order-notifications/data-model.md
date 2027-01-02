---
status: Draft
owner: "Igor Black"
reviewers: []
updated_at: "2027-01-02"
feature_size: "M"
---

# Data model — telegram-order-notifications

> Джерела: [spec](./spec.md) §5, [SAD](./sad.md) §5, §6, §8, [ADR-0002](./adr/0002-sync-cards-by-comparing-with-the-last-sent-text.md).
> Загальні правила ті самі, що в [моделі даних cooling-crm](../cooling-crm/data-model.md).

## ER diagram

```mermaid
erDiagram
    orders ||--o| notification_cards : "shown by"
    orders {
        bigint id PK
        enum status
        varchar ttn
        varchar kit_name
        datetime paid_at
        datetime deleted_at
        datetime updated_at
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
```

`notification_sender` ні з чим не пов'язана. `orders` показано лише з колонками, які читає відправник; ця таблиця не змінюється.

## Entities

Обидві таблиці належать новому модулю `notifications`.

### `notification_cards` (aggregate root)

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

### `notification_sender` (aggregate root)

Один рядок з `id = 1`, як `settings`.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | BIGINT UNSIGNED | PK, CHECK = 1 | без AUTO_INCREMENT |
| `state` | ENUM | NOT NULL DEFAULT `off` | `off`, `on`, `bad_settings`, `group_unavailable` |
| `error` | VARCHAR(255) | NULL | причина для попередження, без ключа бота (AC-11b, AC-12) |
| `quiet_up_to_order_id` | BIGINT UNSIGNED | NOT NULL DEFAULT 0 | межа тихих карток: `id` не більше неї надсилаються без звуку; без FK, 0 — межі немає |
| `chat_id` | VARCHAR(64) | NULL | остання група, яка прийняла картку; рядком, як у налаштуваннях. NULL — ще жодна не прийняла; так само після зміни групи, доки нова не прийме першу картку |

Тимчасова недоступність Telegram окремим станом не є: вона видна з `failed_since` карток.

**Access patterns:** читання й зміна єдиного рядка.

## Правила запису

- Перед кожним надсиланням і редагуванням: `unconfirmed`, за потреби створивши рядок. Якщо позначку не записати, запит не робиться.
- Успіх: записати `message_id` і `sent_text`, скинути `unconfirmed`, `failed_since`, `retry_at`, `error`, `lost_at`, `warning_dismissed_at`; у тій самій транзакції записати `chat_id` відправника.
- Загальний тимчасовий збій: поставити `failed_since` (якщо порожній) і `error` усім карткам, які зараз чекають на надсилання чи редагування, за потреби створивши рядки. Інакше попередження AC-10 порахувало б лише картку, яку відправник пробував.
- Втрата (будь-яка відмова редагувати саме цю картку): `lost_at`, `tried_order_updated_at`; нова спроба, коли `orders.updated_at` відрізняється від записаного. Повторна невдача скидає `warning_dismissed_at`.
- Замовлення видалене до першого надсилання: рядок із `message_id IS NULL` видаляється.
- Інша група: видаляються всі рядки `notification_cards`, `chat_id` стає NULL і зсувається межа (SAD §6, схема 5). Помилка в номері групи й повернення до правильної теж забуває картки, тож у старій групі з'являться другі; Власник обрав це 2026-12-26.
- Тексти порівнює код, а не SQL: порівняння в `utf8mb4` не розрізняє регістр.

## Indexes

| Index | Columns | Query it serves |
|---|---|---|
| `uq_notification_cards_order` | `notification_cards(order_id)` | з'єднання з замовленнями в кожному проході; зміна картки замовлення; прибирання попередження; індекс зовнішнього ключа |

Попередження читають усі рядки: приблизно 100 замовлень, окремі індекси не потрібні.

## Test fixtures

Будуються в тестах, не в міграціях; лише вигадані дані.

- `makeOrder(overrides)` — наявна фікстура замовлення з ТТН `TEST-1`.
- `makeCard(overrides)` — прийнята картка з `message_id` 1.
- `setSenderState(overrides)` — змінює лише передані поля стану відправника; типових значень немає.
