# Data model audit — cooling-crm, 2026-12-25

Міграції лише підготовлені: у `db/migrations/` нічого не записано, переносить їх `implement`.

## Staged migrations

- `docs/features/cooling-crm/migrations/01_create_batches.{up,down}.sql`
- `docs/features/cooling-crm/migrations/02_create_orders.{up,down}.sql`
- `docs/features/cooling-crm/migrations/03_create_order_parts.{up,down}.sql`
- `docs/features/cooling-crm/migrations/04_create_settings.{up,down}.sql`
- `docs/features/cooling-crm/migrations/05_seed_settings.{up,down}.sql`

## Promotion hint

dbmate: `db/migrations/<YYYYMMDDHHMMSS>_<name>.sql`; кожна пара стає одним файлом з `-- migrate:up` і `-- migrate:down`. Позначки часу пізніші за `20261225000000_init` і зростають у порядку 01–05. DDL у MySQL фіксується одразу, тому таблиці створюються з `IF NOT EXISTS`.

## Self-check

| Check | Result |
|---|---|
| Naming | pass: `snake_case`, таблиці в множині (прийнято тут, у репозиторії таблиць ще не було) |
| Down reversibility | pass: кожна пара має `down` |
| FK indexes | pass: `order_parts.order_id` покритий `uq_order_parts_order_batch` |
| Convention adherence | pass з одним відхиленням нижче |
| Run on MySQL 8.4 | одноразовий контейнер: up двічі, чотири порушення обмежень відхилені, down, up, down — без помилок |
| Mermaid | лише структурна перевірка: `mmdc` не встановлений |

## Deviations

- `settings.id` без AUTO_INCREMENT: таблиця з одного рядка, а MySQL не дозволяє CHECK на AUTO_INCREMENT.

## Drift

Немає що порівнювати: модулі ще порожні.

## Notes for api / implement

- `orders.tax_percent` обмежений 0..100, а AC-09 забороняє лише від'ємну ставку: форма замовлення теж має відхиляти понад 100 з поясненням.
- Довжини тексту (255, ТТН 64, телефон 32) і два знаки після коми в цінах та вазі spec не задає: перевірка Zod має відповідати колонкам.
- `timezone: "Z"` у `src/shared/db/pool.ts` (див. data-model.md, Implementation notes).
- AC-18 «усі суми нульові» прочитано як ціна продажу й пораховані суми; вага та ставки лишаються.

## TBD

Немає.
