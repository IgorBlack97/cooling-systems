---
id: T9
title: "Додати взяття та повернення запчастин замовлення"
layer: "infra"
deps: ["T7"]
blocks: ["T11", "T18"]
acs: ["AC-08", "AC-10"]
files_hint: ["src/modules/inventory/data/", "src/modules/inventory/index.ts", "tests/integration/"]
owner: "Igor Black"
estimate: "M"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T9 — Додати взяття та повернення запчастин замовлення

## Place in the sequence

- **Blocked by:** T7 — Реалізувати SQL і серверні дії партій · **Blocks:** T11 — Реалізувати створення замовлення та перевірку повтору ТТН, T18 — Додати вибір партій і діалог повтору ТТН · **Wave:** 4.
- **Lane:** спільні файли з T7, T11, T12, T13, T14, T20 — серіалізується.

## Why (user story)

> **As a** Власник
> **I want** вибрати партії, вагу й ціну і одразу побачити розрахунок
> **So that** мені не треба було рахувати вручну
>
> — `spec.md §4, US-04, verbatim` · [повний текст](../spec.md)

Ця задача дає модулю orders функції, що списують і повертають штуки в його транзакції.

## Inlined context

> **Hard rule:** дію відкриває транзакцію; спершу блокується рядок замовлення, потім партії за зростанням `id` (`SELECT ... FOR UPDATE`); стан, позначка виплати й видалення перевіряються вже під блокуванням; видалене замовлення не змінюється й не скасовується.
>
> — `sad.md §8, Transactions, abridged` · [повний текст](../sad.md)

> **Hard rule:** Import another module only through its `index.ts`.
>
> — `CLAUDE.md §Layout, verbatim` · [повний текст](../../../../CLAUDE.md)

> Рядки взятих запчастин належать `inventory`: вид, назва, магазин, дані для точної ціни, кількість і позначка повернення. `orders` викликає `inventory` (взяти, повернути, прочитати) всередині своєї транзакції. Під час скасування чи видалення рядки не стираються, а позначаються поверненими.
>
> — `adr/0002 §Decision outcome, abridged` · [повний текст](../adr/0002-copy-batch-data-into-order-parts.md)

> Один рядок на пару «замовлення + партія». Під час зміни наявний рядок зберігає копію й міняє лише `quantity`; прибрана партія — видалення рядка з поверненням штук.
>
> — `data-model.md §Entities, table order_parts, abridged` · [повний текст](../data-model.md)

- Примітка розбиття: Функції приймають з'єднання транзакції й не відкривають свою.
- Примітка розбиття: Залишок змінювати відносно (`remaining - ?`), щоб не губити ручне виправлення.

**Fallback:** цього бракує або код суперечить — прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [screens](../screens.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

`order_parts`: `order_id` FK, `batch_id` без FK, копія `kind,name,shop,price_mode,price_amount,batch_quantity`, `quantity >= 1`, `returned_at`; `UNIQUE(order_id, batch_id)`. `batches.remaining` змінюється.

— `data-model.md §Entities, table order_parts, abridged` · [повний текст](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-08 (US-04) — happy path

> **Given** замовлення на 2 комплекти потребує більше кулерів, ніж лишилося в одній партії
> **When** Власник додає кулери з двох різних партій і зберігає замовлення
> **Then** собівартість враховує ціну кожної партії, комісія власника утримується за обидва комплекти, а залишки обох партій зменшуються
>
> — `spec.md §5, AC-08, verbatim` · [повний текст](../spec.md)

### AC-10 (US-04) — domain invariant violation

> **Given** у вибраній партії лишилося 2 штуки
> **When** Власник намагається взяти з неї 3 штуки
> **Then** система не зберігає замовлення, пояснює правило «не можна взяти більше за залишок» і показує доступну кількість
>
> — `spec.md §5, AC-10, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] `src/modules/inventory/data/`: set order parts (різниця), return, read; блокування партій за зростанням `id`, включно з прибраними
- [ ] `src/modules/inventory/index.ts`: експорт
- [ ] `tests/integration/`

## Edge cases

| Case | Behaviour |
|---|---|
| Потрібно більше, ніж залишок | відмова з доступною кількістю по партії, нічого не змінено |
| Повторне повернення | рядки з `returned_at` пропускаються |
| Залишок виправлено до 0, замовлення вже має штуки | збереження без зміни кількості проходить |

## Definition of Done

- [ ] інтеграційні тести взяття, зміни на різницю, повернення й нестачі зелені
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
