---
id: T4
title: "Скласти текст картки замовлення"
layer: "domain"
deps: ["T3"]
blocks: ["T5"]
acs: ["AC-02", "AC-05"]
files_hint: ["src/modules/notifications/domain/card-text.ts", "src/modules/notifications/domain/card-text.test.ts"]
owner: "Igor Black"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T4 — Скласти текст картки замовлення

## Place in the sequence

- **Blocked by:** T3 — Створити каркас модуля notifications і довести, що збірка приймає запуск відправника · **Blocks:** T5 — Вирішувати чистою функцією, яку картку обробляти наступною · **Wave:** 2.
- **Lane:** own lane.

## Why (user story)

> **As a** Підрядник
> **I want** щоб картка показувала те, що зараз записано в CRM
> **So that** не відправити за старим ТТН чи скасоване замовлення
>
> — `spec.md §4, US-02, verbatim` · [повний текст](../spec.md)

Ця задача визначає, що саме Підрядник бачить на картці.

## Inlined context

> | Видалені замовлення | Нова картка для видаленого замовлення не створюється; наявна отримує позначку «Видалено» | тут; AC-05, AC-06, AC-07, AC-12c |
>
> — `sad.md §8, verbatim` · [повний текст](../sad.md)

> | Internationalisation | Текст картки й попереджень українською | [CLAUDE.md](../../../../CLAUDE.md) |
>
> — `sad.md §8, verbatim` · [повний текст](../sad.md)

> **Chosen:** Option 1. Дії над замовленнями не змінюються, тому жодна з них не може «забути» про картку, а вибір карток під час першого заповнення, повторного ввімкнення й зміни групи не потребує окремої логіки. Тихо чи зі звуком надсилати — окреме правило зі збереженою межею ([sad](../sad.md) §8).
>
> — `adr/0002, Decision outcome, verbatim` · [повний текст](../adr/0002-sync-cards-by-comparing-with-the-last-sent-text.md)

> Тексти порівнює код, а не SQL: порівняння в `utf8mb4` не розрізняє регістр.
>
> — `data-model.md §Правила запису, abridged` · [повний текст](../data-model.md)

- Рішення розбиття (не з upstream): звичайний текст без `parse_mode`, щоб назву й ТТН не треба було екранувати. Рядки: «Замовлення №12», «Комплект: …» (пропускається, коли назви немає), «ТТН: …», «Стан: …» з `STATUS_LABELS`; для видаленого замість рядка стану — «Видалено».

**Fallback:** цього бракує або код суперечить: прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-02 — domain invariant

> **Given** замовлення має клієнта, телефон, коментар, склад і суми
> **When** CRM надсилає або оновлює його картку
> **Then** на картці є лише номер, назва комплекту, ТТН і стан (у видаленого замовлення позначка «Видалено» замість стану); інших даних замовлення там немає
>
> — `spec.md §5, AC-02, verbatim` · [повний текст](../spec.md)

### AC-05 — happy path

> **Given** замовлення має картку
> **When** Власник видаляє замовлення
> **Then** картка лишається в групі з тими самими номером, назвою комплекту й ТТН, а замість стану на ній позначка «Видалено»
>
> — `spec.md §5, AC-05, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] Тести в `src/modules/notifications/domain/card-text.test.ts`
- [ ] `cardText(order: CardOrder): string` у `src/modules/notifications/domain/card-text.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| Назви комплекту немає | Рядка «Комплект» немає |
| Скасоване замовлення | «Стан: Скасоване» |
| Видалене скасоване замовлення | Лише «Видалено» |
| У вхідних даних є клієнт, телефон чи суми | У текст не потрапляють: функція приймає лише `CardOrder` |

## Definition of Done

- [ ] unit-тести: текст містить лише номер, назву (якщо є), ТТН і стан; для видаленого замовлення «Видалено» замість стану.
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
