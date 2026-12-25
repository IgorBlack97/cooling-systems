---
id: T14
title: "Написати запити списку, боргу та пошуку"
layer: "infra"
deps: ["T1", "T10"]
blocks: ["T15"]
acs: ["AC-20", "AC-21", "AC-24"]
files_hint: ["src/modules/orders/data/", "src/modules/orders/index.ts", "tests/integration/"]
owner: "Igor Black"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T14 — Написати запити списку, боргу та пошуку

## Place in the sequence

- **Blocked by:** T1 — Перенести staged-міграції в db/migrations, T10 — Написати формулу замовлення, перевірку полів і правила станів · **Blocks:** T15 — Зробити сторінку списку замовлень із боргом і відборами · **Wave:** 3.
- **Lane:** спільні файли з T7, T9, T11, T12, T13, T20 — серіалізується.

## Why (user story)

> **As a** Власник
> **I want** знайти замовлення за ТТН чи іменем клієнта і відібрати за станом
> **So that** я швидко відповів клієнту й побачив незавершене
>
> — `spec.md §4, US-10, verbatim` · [повний текст](../spec.md)

Ця задача повертає відібрані замовлення й борг простими SQL-запитами.

## Inlined context

> **Hard rule:** Plain SQL through `mysql2` with `?` parameters. No ORM or query builder. SQL lives in `data/`.
>
> — `CLAUDE.md §Conventions, verbatim` · [повний текст](../../../../CLAUDE.md)

> Сума підряднику, що діє: `COALESCE(contractor_manual_amount, contractor_auto_amount)`. Пошук `LIKE '%…%'` індекс не прискорює; на 2000 замовлень повного перегляду досить.
>
> — `data-model.md §Entities, table orders, abridged` · [повний текст](../data-model.md)

> Борг — за всіма нескасованими, невидаленими й невиплаченими, не залежить від пошуку й відборів. Відбори: стан, виплата, «Видалені»; пошук за частиною ТТН чи імені клієнта; новіші зверху.
>
> — `screens.md §SCR-01, Правила, abridged` · [повний текст](../screens.md)

- Примітка розбиття: Екранувати `%`, `_`, `\` у пошуковому рядку.
- Примітка розбиття: Без поділу на сторінки (sad §7).

**Fallback:** цього бракує або код суперечить — прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [screens](../screens.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

`orders`: лише читання (`idx_orders_deleted_paid`).

— `data-model.md §Indexes, abridged` · [повний текст](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-20 (US-07) — cross-context

> **Given** є нескасоване та вже скасоване замовлення
> **When** Власник видаляє кожне з них і підтверджує
> **Then** обидва зникають зі звичайного списку й боргу, запчастини нескасованого повертаються на склад, а запчастини скасованого вдруге не повертаються; записи не стираються: через відбір «Видалені» Власник може їх знайти за ТТН чи іменем і лише переглянути з даними на момент видалення, у боргу й залишках вони не враховуються, а попередження про повтор ТТН їх не бачить
>
> — `spec.md §5, AC-20, verbatim` · [повний текст](../spec.md)

### AC-21 (US-08) — happy path

> **Given** є три невиплачені нескасовані замовлення із сумами підряднику 596,00, 300,00 і −40,00 грн
> **When** Власник дивиться борг і позначає перше «виплачено підряднику»
> **Then** борг змінюється з 856,00 грн на 260,00 грн, а зняття позначки повертає замовлення в борг
>
> — `spec.md §5, AC-21, verbatim` · [повний текст](../spec.md)

### AC-24 (US-10) — happy path

> **Given** у списку є замовлення в різних станах
> **When** Власник шукає за частиною ТТН чи імені клієнта або відбирає за станом і позначкою виплати
> **Then** система показує лише відповідні замовлення, а якщо таких немає, прямо про це повідомляє
>
> — `spec.md §5, AC-24, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] `src/modules/orders/data/`: list з відборами, debt
- [ ] `src/modules/orders/index.ts`
- [ ] `tests/integration/`

## Edge cases

| Case | Behaviour |
|---|---|
| Немає невиплачених | борг «0.00», не NULL |
| Пошук `%` | шукає сам символ |
| Без відбору «Видалені» | видалені не повертаються |

## Definition of Done

- [ ] інтеграційні тести: борг 596 + 300 − 40 = 856 (без першого 260), пошук і відбори
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
