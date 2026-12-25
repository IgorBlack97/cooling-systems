---
id: T5
title: "Реалізувати модуль налаштувань і сторінку /settings"
layer: "app"
deps: ["T1", "T2", "T3"]
blocks: ["T17", "T20"]
acs: ["AC-22", "AC-23"]
files_hint: ["src/modules/settings/", "src/app/settings/"]
owner: "Igor Black"
estimate: "M"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T5 — Реалізувати модуль налаштувань і сторінку /settings

## Place in the sequence

- **Blocked by:** T1 — Перенести staged-міграції в db/migrations, T2 — Додати грошові функції та обгортку транзакції в shared, T3 — Додати спільні UI-компоненти, навігацію та екран несправності · **Blocks:** T17 — Зробити форму нового замовлення з розрахунком, T20 — Перевірити одночасне списання та швидкодію · **Wave:** 2.
- **Lane:** own lane.

## Why (user story)

> **As a** Власник
> **I want** змінювати ціну грама друку, податок і комісію власника
> **So that** нові замовлення рахувалися за актуальними умовами
>
> — `spec.md §4, US-09, verbatim` · [повний текст](../spec.md)

Ця задача реалізує всю історію: читання, перевірку, збереження ставок і екран SCR-05.

## Inlined context

> Обраний підхід: проста CRM для одного користувача, яка повторює робочий процес таблиці.
>
> — `spec.md §1, abridged` · [повний текст](../spec.md)

> **Hard rule:** Plain SQL through `mysql2` with `?` parameters. No ORM or query builder. SQL lives in `data/`.
>
> — `CLAUDE.md §Conventions, verbatim` · [повний текст](../../../../CLAUDE.md)

> **Hard rule:** Server actions validate input with Zod and return `{ ok: true, data }` or `{ ok: false, fieldErrors, message }`. Exceptions are for faults only.
>
> — `CLAUDE.md §Conventions, abridged` · [повний текст](../../../../CLAUDE.md)

> перевіряє межі → значення допустимі: записує ставки, замовлення не змінює; порожнє, від'ємне або податок понад 100%: допустимі межі біля полів.
>
> — `sad.md §6, «Налаштування ставок», abridged` · [повний текст](../sad.md)

> default — три поля зі збереженими значеннями; validation; saving — кнопка заблокована; success — «Збережено. Нові ставки діятимуть для нових замовлень.»
>
> — `screens.md §SCR-05, abridged` · [повний текст](../screens.md)

- Примітка розбиття: Сторінка читає базу під час запиту: `export const dynamic = "force-dynamic"`. CI виконує `pnpm build` до `pnpm db:up`, тож статичний пререндер упаде.
- Примітка розбиття: Якщо серверна дія кинула виняток, форма лишається з введеними даними і показує Alert про недоступну базу (screens.md «Спільне», fault).
- Примітка розбиття: `index.ts` експортує читання ставок: його бере форма нового замовлення.

**Fallback:** цього бракує або код суперечить — прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [screens](../screens.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

`settings`: один рядок `id = 1`; `gram_price DECIMAL(10,4) >= 0`, `tax_percent DECIMAL(5,2)` 0..100, `owner_fee_per_kit DECIMAL(12,2) >= 0`. Читання й `UPDATE`.

— `data-model.md §Entities, table settings, abridged` · [повний текст](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-22 (US-09) — cross-context

> **Given** є замовлення, створене за ціною грама 0,60 грн, податком 7% і комісією 100 грн
> **When** Власник змінює ці налаштування
> **Then** наявне замовлення не змінюється, і під час його відкриття чи редагування нові значення не підставляються, а форма нового замовлення заповнюється новими значеннями
>
> — `spec.md §5, AC-22, verbatim` · [повний текст](../spec.md)

### AC-23 (US-09) — error

> **Given** Власник відкрив налаштування
> **When** він намагається зберегти порожнє чи від'ємне значення або податок понад 100%
> **Then** система не зберігає налаштування і пояснює допустимі межі
>
> — `spec.md §5, AC-23, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] `src/modules/settings/domain/`: Zod-схема ставок + тести
- [ ] `src/modules/settings/data/`, `actions/`, `index.ts`
- [ ] `src/modules/settings/ui/`, `src/app/settings/page.tsx`

## Edge cases

| Case | Behaviour |
|---|---|
| Порожнє поле | не стає нулем, повертається помилка поля |
| Податок 100 | приймається |
| Податок 100,01 | відхиляється з поясненням меж |

## Definition of Done

- [ ] unit-тести меж і інтеграційний тест збереження ставок; сторінка зберігає та показує повідомлення
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
