---
id: T7
title: "Реалізувати SQL і серверні дії партій"
layer: "app"
deps: ["T1", "T2", "T6"]
blocks: ["T8", "T9"]
acs: ["AC-01", "AC-04", "AC-05", "AC-06", "AC-28", "AC-29"]
files_hint: ["src/modules/inventory/data/", "src/modules/inventory/actions/", "src/modules/inventory/index.ts", "tests/integration/"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T7 — Реалізувати SQL і серверні дії партій

## Place in the sequence

- **Blocked by:** T1 — Перенести staged-міграції в db/migrations, T2 — Додати грошові функції та обгортку транзакції в shared, T6 — Написати доменні правила партій · **Blocks:** T8 — Зробити сторінку складу та діалоги партії, T9 — Додати взяття та повернення запчастин замовлення · **Wave:** 3.
- **Lane:** спільні файли з T9, T11, T12, T13, T14, T20 — серіалізується.

## Why (user story)

> **As a** Власник
> **I want** змінити або видалити партію, з якої ще нічого не взято, а в будь-якій партії виправити залишок
> **So that** помилка введення не спотворила собівартість і залишки відповідали тому, що є насправді
>
> — `spec.md §4, US-03, verbatim` · [повний текст](../spec.md)

Ця задача реалізує збереження, читання складу, зміну, видалення й виправлення залишку.

## Inlined context

> **Hard rule:** Plain SQL through `mysql2` with `?` parameters. No ORM or query builder. SQL lives in `data/`.
>
> — `CLAUDE.md §Conventions, verbatim` · [повний текст](../../../../CLAUDE.md)

> **Hard rule:** Server actions validate input with Zod and return `{ ok: true, data }` or `{ ok: false, fieldErrors, message }`. Exceptions are for faults only.
>
> — `CLAUDE.md §Conventions, abridged` · [повний текст](../../../../CLAUDE.md)

> **Hard rule:** Import another module only through its `index.ts`.
>
> — `CLAUDE.md §Layout, verbatim` · [повний текст](../../../../CLAUDE.md)

> **Hard rule:** дію відкриває транзакцію; спершу блокується рядок замовлення, потім партії за зростанням `id` (`SELECT ... FOR UPDATE`); стан, позначка виплати й видалення перевіряються вже під блокуванням; видалене замовлення не змінюється й не скасовується.
>
> — `sad.md §8, Transactions, abridged` · [повний текст](../sad.md)

> транзакція, блокування партії → читає, скільки штук взято чинними замовленнями → щось взято: rollback, правило й кількість; інакше записує нові дані, залишок = кількості, виправлення = 0, або прибирає партію.
>
> — `sad.md §6, «Зміна або видалення партії», abridged` · [повний текст](../sad.md)

> Рядок `order_parts` може посилатися на партію, якої вже немає.
>
> — `adr/0002 §Consequences, abridged` · [повний текст](../adr/0002-copy-batch-data-into-order-parts.md)

- Примітка розбиття: «Взято» = `SUM(order_parts.quantity)` з `returned_at IS NULL`, а не різниця лічильників.
- Примітка розбиття: Тут створюється `tests/integration/fixtures.ts` з `makeBatch` (data-model §Test fixtures); лише вигадані дані.

**Fallback:** цього бракує або код суперечить — прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [screens](../screens.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

`batches`: `name` NOT NULL, `shop` NULL, `quantity >= 1`, `remaining >= 0`, `correction`, `price_mode`, `price_amount`. `order_parts`: лише читання за `idx_order_parts_batch_returned`.

— `data-model.md §Entities, tables batches, order_parts, abridged` · [повний текст](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-01 (US-01) — happy path

> **Given** Власник додає партію кулерів із назвою та магазином
> **When** він вводить 40 штук і загальну ціну 5213,00 грн
> **Then** система показує ціну за штуку 130,33 грн і зберігає партію із залишком 40 штук
>
> — `spec.md §5, AC-01, verbatim` · [повний текст](../spec.md)

### AC-04 (US-02) — happy path

> **Given** з партії на 40 кулерів нескасовані замовлення взяли 13 штук
> **When** Власник відкриває склад
> **Then** він бачить залишок 27 штук у партії (якщо залишок не виправляли вручну) та сумарний залишок кожного з чотирьох видів запчастин; партія із залишком 0 має статус «використана», інакше «активна»
>
> — `spec.md §5, AC-04, verbatim` · [повний текст](../spec.md)

### AC-05 (US-03) — happy path

> **Given** з партії не взято жодної штуки в жодному нескасованому замовленні
> **When** Власник змінює її дані або видаляє її
> **Then** система зберігає нові значення або прибирає партію зі складу; після зміни купленої кількості залишок дорівнює їй, а позначка «виправлено вручну» знімається
>
> — `spec.md §5, AC-05, verbatim` · [повний текст](../spec.md)

### AC-06 (US-03) — domain invariant violation

> **Given** з партії взято хоча б одну штуку в нескасованому замовленні
> **When** Власник намагається змінити назву, магазин, куплену кількість чи ціну партії або видалити її
> **Then** система блокує дію і пояснює правило «партія, з якої вже брали, незмінна», показуючи, скільки штук із неї взято; виправити залишок при цьому можна (AC-28)
>
> — `spec.md §5, AC-06, verbatim` · [повний текст](../spec.md)

### AC-28 (US-03) — happy path

> **Given** партія, з якої замовлення вже брали, має залишок 0 і статус «використана»
> **When** Власник вписує залишок 10
> **Then** система зберігає залишок 10, показує статус «активна» й позначку «виправлено вручну» з різницею +10; назва, магазин, куплена кількість і ціна не змінюються, а наступні замовлення віднімають і повертають штуки вже від цього числа
>
> — `spec.md §5, AC-28, verbatim` · [повний текст](../spec.md)

### AC-29 (US-03) — error

> **Given** Власник виправляє залишок партії
> **When** він вводить порожнє, дробове чи від'ємне значення
> **Then** система не зберігає його й пояснює, що залишок — це ціле число від 0
>
> — `spec.md §5, AC-29, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] `src/modules/inventory/data/`: список, блокування, insert/update/delete, взята кількість
- [ ] `src/modules/inventory/actions/`: create, update, delete, set remaining
- [ ] `src/modules/inventory/index.ts`
- [ ] `tests/integration/`: інтеграційні тести дій і фікстури

## Edge cases

| Case | Behaviour |
|---|---|
| З партії взяли, поки був відкритий діалог | відмова з кількістю взятих штук |
| Партії вже немає (інше вікно) | відмова з повідомленням, не виняток |
| Виправлення залишку партії, з якої брали | дозволене |

## Definition of Done

- [ ] інтеграційні тести AC-01, AC-05, AC-06, AC-28, AC-29 зелені
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
