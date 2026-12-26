# Data model audit — telegram-order-notifications, 2026-12-26

Міграції лише підготовлені: у `db/migrations/` нічого не записано, переносить їх `implement`.

## Staged migrations

- `docs/features/telegram-order-notifications/migrations/01_create_notification_cards.{up,down}.sql`
- `docs/features/telegram-order-notifications/migrations/02_create_notification_sender.{up,down}.sql`
- `docs/features/telegram-order-notifications/migrations/03_seed_notification_sender.{up,down}.sql`

## Promotion hint

dbmate: кожна пара стає одним файлом `db/migrations/<YYYYMMDDHHMMSS>_<name>.sql` з `-- migrate:up` і `-- migrate:down`. Позначки часу пізніші за `20261225000009_add_shipped_status` і зростають у порядку 01–03. Разом із перенесенням оновити `docs/features/cooling-crm/data-model.md` (вимога CLAUDE.md).

## Self-check

| Check | Result |
|---|---|
| Naming | pass |
| Down reversibility | pass |
| FK indexes | pass: `notification_cards.order_id` покритий `uq_notification_cards_order` |
| Convention adherence | pass з відхиленнями нижче |
| Run on MySQL 8.4 | одноразовий контейнер: наявні міграції, up двічі, три порушення обмежень відхилені, down, up, down без помилок |
| Mermaid | лише структурна перевірка: `mmdc` не встановлений |

## Deviations

- `notification_sender.id` без AUTO_INCREMENT: таблиця з одного рядка, як `settings`.
- Нові таблиці без `created_at` і `updated_at`: жоден запит їх не читає (так само `settings`, `order_presets`, `order_parts`).

## Breaking changes

Немає: лише нові таблиці.

## Drift

Нових доменних типів ще немає. Відправник читає з `orders` наявні `id`, `status`, `ttn`, `kit_name`, `deleted_at`, `updated_at`; значення `status` у коді й базі збігаються.

## Known limits

- `orders.updated_at` має точність до секунди: друга зміна в ту саму секунду, що й спроба по втраченій картці, не викличе нової спроби.
- Помилка в номері групи й повернення до правильної дає другі картки (рішення Власника 2026-12-26: лишити, як у SAD).
- Поки нова група не прийняла жодної картки, кожен перезапуск знову бачить «іншу групу» й зсуває межу: створені тим часом замовлення надійдуть без звуку.

## TBD

Немає.

## Next

`api telegram-order-notifications`. Зовнішнього API фіча не додає (SAD §4).
