---
id: T1
title: "Перенести staged-міграції в db/migrations"
layer: "migration"
deps: []
blocks: ["T5", "T7", "T14"]
acs: ["AC-07", "AC-10"]
files_hint: ["docs/features/cooling-crm/migrations/", "db/migrations/"]
owner: "Igor Black"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T1 — Перенести staged-міграції в db/migrations

## Place in the sequence

- **Blocked by:** — · **Blocks:** T5 — Реалізувати модуль налаштувань і сторінку /settings, T7 — Реалізувати SQL і серверні дії партій, T14 — Написати запити списку, боргу та пошуку · **Wave:** 1.
- **Lane:** own lane.

## Why (user story)

> **As a** Власник
> **I want** вибрати партії, вагу й ціну і одразу побачити розрахунок
> **So that** мені не треба було рахувати вручну
>
> — `spec.md §4, US-04, verbatim` · [повний текст](../spec.md)

Ця задача дає таблиці, в яких живуть замовлення, партії, взяті запчастини й ставки.

## Inlined context

> `db/migrations/<YYYYMMDDHHMMSS>_<name>.sql` з блоками `-- migrate:up` і `-- migrate:down`. Пари `*.up.sql` / `*.down.sql` під час перенесення зливаються в один такий файл.
>
> — `architecture-map.md §Conventions, Migrations, abridged` · [повний текст](../../../architecture-map.md)

> `uq_orders_form_key`, `idx_orders_ttn`, `idx_orders_deleted_paid`, `uq_order_parts_order_batch`, `idx_order_parts_batch_returned`.
>
> — `data-model.md §Indexes, abridged` · [повний текст](../data-model.md)

- Примітка розбиття: Нові мітки часу мають бути пізніші за наявну `20261225000000_init.sql`, порядок 01→05 зберігається.
- Примітка розбиття: `db:rollback` відкочує по одній міграції: перевірка повного відкату — 5 викликів.

**Fallback:** цього бракує або код суперечить — прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [screens](../screens.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

Таблиці `batches`, `orders`, `order_parts`, `settings` і початковий рядок (0,60 грн, 7%, 100 грн). SQL не переписувати, а переносити з пар `docs/features/cooling-crm/migrations/01_*` … `05_*` (`*.up.sql` → `migrate:up`, `*.down.sql` → `migrate:down`).

— `data-model.md §Entities, abridged` · [повний текст](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-07 (US-04) — happy path

> **Given** налаштування: грам друку 0,60 грн, податок 7%, комісія власника 100 грн; на складі є потрібні запчастини
> **When** Власник створює замовлення на 1 комплект із ТТН, вагою 120 г, трьома кулерами по 130,00 грн, платою керування 180,00 грн, блоком живлення 150,00 грн і ціною продажу 1600,00 грн
> **Then** система показує собівартість 792,00 грн, суму після податку 1488,00 грн, націнку 696,00 грн і суму підряднику 596,00 грн, зберігає замовлення «в роботі» та зменшує залишки вибраних партій
>
> — `spec.md §5, AC-07, verbatim` · [повний текст](../spec.md)

### AC-10 (US-04) — domain invariant violation

> **Given** у вибраній партії лишилося 2 штуки
> **When** Власник намагається взяти з неї 3 штуки
> **Then** система не зберігає замовлення, пояснює правило «не можна взяти більше за залишок» і показує доступну кількість
>
> — `spec.md §5, AC-10, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] Створити 5 файлів у `db/migrations/`, по одному на staged-пару
- [ ] `pnpm db:migrate:test`, 5× `pnpm db:rollback:test`, знову `pnpm db:migrate:test`
- [ ] `pnpm db:migrate` на робочій базі

## Edge cases

| Case | Behaviour |
|---|---|
| Повторний прогін після повного відкату | застосовується без помилок |
| Відкат seed-міграції | прибирає лише рядок `id = 1` |

## Definition of Done

- [ ] міграції з live `db/migrations/` застосовуються й відкочуються чисто на тестовій базі
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
