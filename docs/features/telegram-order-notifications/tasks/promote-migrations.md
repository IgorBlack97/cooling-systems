---
id: T2
title: "Перенести staged-міграції сповіщень у db/migrations"
layer: "migration"
deps: []
blocks: ["T7"]
acs: ["AC-07", "AC-12b"]
files_hint: ["db/migrations/", "docs/features/telegram-order-notifications/migrations/", "tests/integration/fixtures.ts", "tests/integration/schema.test.ts", "docs/features/cooling-crm/data-model.md"]
owner: "Igor Black"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T2 — Перенести staged-міграції сповіщень у db/migrations

## Place in the sequence

- **Blocked by:** — · **Blocks:** T7 — Писати й читати стан карток та відправника · **Wave:** 1.
- **Lane:** міграції, виконується окремо.

## Why (user story)

> **As a** Власник
> **I want** щоб після ввімкнення в групі з'явилися картки всіх наявних замовлень
> **So that** табло одразу було повним
>
> — `spec.md §4, US-03, verbatim` · [повний текст](../spec.md)

Ця задача дає таблиці, у яких живе стан карток і відправника.

## Inlined context

> Обидві таблиці належать новому модулю `notifications`.
>
> — `data-model.md §Entities, verbatim` · [повний текст](../data-model.md)

> dbmate: кожна пара стає одним файлом `db/migrations/<YYYYMMDDHHMMSS>_<name>.sql` з `-- migrate:up` і `-- migrate:down`. Позначки часу пізніші за `20261225000009_add_shipped_status` і зростають у порядку 01–03. Разом із перенесенням оновити `docs/features/cooling-crm/data-model.md` (вимога CLAUDE.md).
>
> — `_audit/data-model-2026-12-26.md §Promotion hint, verbatim` · [повний текст](../_audit/data-model-2026-12-26.md)

> - Пуш у `main` випускає нову версію на сервер, її міграції змінюють справжні дані ([operations](../../operations.md)).
>
> — `sad.md §2, verbatim` · [повний текст](../sad.md)

- Рішення розбиття (не з upstream): `resetDatabase()` видаляє `notification_cards` **перед** `orders` (інакше FK зламає наявні тести) і повертає рядок `notification_sender` у стан за замовчуванням.

**Fallback:** цього бракує або код суперечить: прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

Staged-пари `docs/features/telegram-order-notifications/migrations/01_create_notification_cards.*`, `02_create_notification_sender.*`, `03_seed_notification_sender.*`: переносити SQL без змін (`*.up.sql` → `migrate:up`, `*.down.sql` → `migrate:down`). Колонки: [data-model.md §Entities](../data-model.md). Таблиця `orders` не змінюється.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-07 — happy path

> **Given** у CRM є замовлення, а сповіщення ще не вмикали
> **When** Власник їх вмикає
> **Then** усі невидалені замовлення в будь-якому стані отримують картки без звуку, від старіших до новіших, поступово (замовлення, створені під час заповнення, див. AC-01b); після перезапуску CRM заповнення триває з того місця, де зупинилося
>
> — `spec.md §5, AC-07, verbatim` · [повний текст](../spec.md)

### AC-12b — edge: вимкнули й увімкнули знову

> **Given** сповіщення вимикали, і за цей час замовлення створювали чи змінювали
> **When** Власник їх знову вмикає з тією самою групою
> **Then** наявні картки оновлюються, а відсутні створюються без звуку; другої картки в жодного замовлення не з'являється
>
> — `spec.md §5, AC-12b, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] Три файли в `db/migrations/` з мітками пізніше за `20261225000009`, порядок 01→03
- [ ] Доповнити `resetDatabase()` у `tests/integration/fixtures.ts`, додати `makeCard` і `setSenderState`
- [ ] Оновити очікуваний список таблиць у `tests/integration/schema.test.ts`, перевірити рядок `id = 1`
- [ ] Додати обидві таблиці в `docs/features/cooling-crm/data-model.md` (вимога CLAUDE.md)
- [ ] `pnpm db:migrate:test`, 3× `pnpm db:rollback:test`, знову `pnpm db:migrate:test`, потім `pnpm db:migrate`

## Edge cases

| Case | Behaviour |
|---|---|
| Повторний прогін після повного відкату | Застосовується без помилок |
| Відкат seed-міграції | Прибирає лише рядок `id = 1` |

## Definition of Done

- [ ] три міграції застосовуються й відкочуються на тестовій базі; `tests/integration/schema.test.ts` бачить дві нові таблиці й рядок відправника; наявні інтеграційні тести зелені.
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
