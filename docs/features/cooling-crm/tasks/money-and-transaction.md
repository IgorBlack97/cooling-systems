---
id: T2
title: "Додати грошові функції та обгортку транзакції в shared"
layer: "infra"
deps: []
blocks: ["T5", "T6", "T7", "T10"]
acs: ["AC-01", "AC-07"]
files_hint: ["src/shared/money/", "src/shared/db/"]
owner: "Igor Black"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T2 — Додати грошові функції та обгортку транзакції в shared

## Place in the sequence

- **Blocked by:** — · **Blocks:** T5 — Реалізувати модуль налаштувань і сторінку /settings, T6 — Написати доменні правила партій, T7 — Реалізувати SQL і серверні дії партій, T10 — Написати формулу замовлення, перевірку полів і правила станів · **Wave:** 1.
- **Lane:** own lane.

## Why (user story)

> **As a** Власник
> **I want** вибрати партії, вагу й ціну і одразу побачити розрахунок
> **So that** мені не треба було рахувати вручну
>
> — `spec.md §4, US-04, verbatim` · [повний текст](../spec.md)

Ця задача дає точну арифметику й транзакцію, на яких стоять усі розрахунки та зміни залишків.

## Inlined context

> **Hard rule:** Money: `DECIMAL` in the database, strings at the boundary, `decimal.js` in calculations. Order totals are rounded to kopiyky; the unit price is not rounded.
>
> — `CLAUDE.md §Conventions, abridged` · [повний текст](../../../../CLAUDE.md)

> **Hard rule:** розбіжність із ручним обчисленням ≤ 0,01 грн; суми замовлення округлюються до копійки, ціна за штуку не округлюється в розрахунках.
>
> — `spec.md §6, Точність розрахунків, abridged` · [повний текст](../spec.md)

> `DATETIME` отримує час сесії MySQL (UTC), а `mysql2` типово читає його як місцевий. У `src/shared/db/pool.ts` треба задати `timezone: "Z"`.
>
> — `data-model.md §Implementation notes, abridged` · [повний текст](../data-model.md)

> `shared/db/` — пул і обгортка транзакції; `shared/money/` — decimal.js: розбір, округлення, формат.
>
> — `sad.md §5, abridged` · [повний текст](../sad.md)

- Примітка розбиття: Округлення — `ROUND_HALF_UP` (як у таблиці; AC-01: 130,325 → 130,33).
- Примітка розбиття: Розбір приймає і кому, і крапку; формат — два знаки з комою.
- Примітка розбиття: Тут же `unitPrice` і `lineCost(priceMode, priceAmount, batchQuantity, qty)`: для `total` це `priceAmount * qty / batchQuantity`, ділення останнім. Функції в `shared/money`, бо клієнтській формі замовлення не можна імпортувати код з `inventory`.

**Fallback:** цього бракує або код суперечить — прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [screens](../screens.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-01 (US-01) — happy path

> **Given** Власник додає партію кулерів із назвою та магазином
> **When** він вводить 40 штук і загальну ціну 5213,00 грн
> **Then** система показує ціну за штуку 130,33 грн і зберігає партію із залишком 40 штук
>
> — `spec.md §5, AC-01, verbatim` · [повний текст](../spec.md)

### AC-07 (US-04) — happy path

> **Given** налаштування: грам друку 0,60 грн, податок 7%, комісія власника 100 грн; на складі є потрібні запчастини
> **When** Власник створює замовлення на 1 комплект із ТТН, вагою 120 г, трьома кулерами по 130,00 грн, платою керування 180,00 грн, блоком живлення 150,00 грн і ціною продажу 1600,00 грн
> **Then** система показує собівартість 792,00 грн, суму після податку 1488,00 грн, націнку 696,00 грн і суму підряднику 596,00 грн, зберігає замовлення «в роботі» та зменшує залишки вибраних партій
>
> — `spec.md §5, AC-07, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] `src/shared/money/`: parse, round, format, `unitPrice`, `lineCost` + `*.test.ts`
- [ ] `src/shared/db/`: `withTransaction(fn)` (commit / rollback / release), `timezone: "Z"` у `pool.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| Порожній або нечисловий рядок | розбір повертає відмову, не `NaN` |
| Виняток усередині транзакції | rollback і повернення з'єднання в пул |

## Definition of Done

- [ ] unit-тести: 5213,00 / 40 = 130,325 → «130,33»; `lineCost` без проміжного округлення
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
