---
id: T29
title: "Збудувати список замовлень SCR-05 з пошуком за ТТН"
layer: "ui"
deps: ["T16", "T25", "T26"]
blocks: []
acs: ["AC-23"]
files_hint: ["src/app/(app)/orders/page.tsx", "tests/e2e/orders-list.spec.ts"]
owner: "Igor Black"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T29 — Збудувати список замовлень SCR-05 з пошуком за ТТН

## Place in the sequence

- **Blocked by:** T16 — Реалізувати читання замовлень, налаштування (коефіцієнт, ціна грама) і джерела замовлень, T25 — Створити компоненти відображення: StatusBadge, DataList, Card, StatCard, Money, Skeleton, EmptyState, ConfirmPanel, Tabs, T26 — Збудувати екран входу SCR-01, захист усіх сторінок і дій та /healthz · **Blocks:** — · **Wave:** 7, стартує після завершення T16, T25, T26 (найдовший ланцюг до цієї задачі).
- **Lane:** own lane (спільних файлів з іншими задачами немає).

## Why (user story)

> **As a** Власник
> **I want** окремо відмічати оплату («не оплачено», «оплачено») і доставку («не відправлено», «відправлено», «отримано»), вносити ТТН, а до відправлення редагувати й скасовувати замовлення
> **So that** статуси й помилки виправляються в системі, а не кольором клітинок, і накладений платіж (відправлено, але не оплачено) обліковується правильно
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає список замовлень (перенесені й нові однаково) з пошуком за ТТН, де скасовані лишаються з номером і бейджем.

## Inlined context

**SCR-05 — стани:**

> | State | Trigger / condition | Components | Source-ref |
> |---|---|---|---|
> | default | список за номером: номер, клієнт, сума, статуси оплати й доставки, ТТН; перенесені й нові однаково; пошук за ТТН (AC-23) | AppShell, TextField (пошук), DataList, StatusBadge, Button («Нове замовлення») | W-05 |
> | loading | читання даних | Skeleton | W-05 |
> | empty | замовлень ще немає | EmptyState, Button | W-05 |
> | search-empty | за ТТН нічого не знайдено | EmptyState | W-05 |
> | search-multi | кілька замовлень з однаковою ТТН показані всі (AC-23) | DataList | W-05 |
> | cancelled | рядок із бейджем «скасовано», номер лишається (AC-29, AC-65) | StatusBadge | W-05 |
> | error | збій читання | Alert, Button | W-05 |
>
> — `screens.md §Screens, SCR-05, states, verbatim` · full text: [screens.md](../screens.md)

> ```text
> W-05
> +--------------------------------------------+
> | Замовлення   [ТТН: ________]  [Нове]       |
> | #107  Test User  1 700 ₴ [оплачено][відпр.]|
> | #106  -          1 500 ₴ [не оплач.][отрим]|
> | #105  ТТН 123    900 ₴   [скасовано]       |
> +--------------------------------------------+
> ```
>
> — `screens.md §Screens, SCR-05, wireframe W-05, verbatim` · full text: [screens.md](../screens.md)

**Рішення ADR (Server Actions і сесія в кожній дії):**

> **Chosen:** варіант 1. `target_surfaces: [web-frontend]`. Сторінки є серверними компонентами й читають дані через `app` шар модулів; інтерактивні частини (насамперед SCR-06) є клієнтськими компонентами, що викликають Server Actions. Server Actions є звичайними HTTP POST на сервер, тому **кожна дія сама перевіряє сесію (ADR-0003) і викликає `app` модуля, який валідує вхідні дані**, а не покладається на закритість сторінок. Публічного JSON-API немає; за потреби його можна додати пізніше як тонкі Route Handlers над тими самими use case-ами. Варіант 2 дає надто незручну форму комплектації на телефоні, варіант 3 збільшує поверхню атаки без заявлених клієнтів.
>
> — `ADR-0001 §Decision outcome, verbatim` · full text: [ADR-0001](../adr/0001-render-ui-on-the-server-with-client-islands-and-server-actions.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Сторінка викликає `orders.listOrders({ trackingNumber })` із T16 (параметр пошуку — у query string, без Server Action).

## Acceptance criteria

### AC-23 — happy path

> **Given** один клієнт замовив дві системи охолодження
> **When** Власник створює два окремі замовлення й вносить в обидва однакову ТТН
> **Then** система приймає обидва замовлення з однаковою ТТН і показує обидва за цією ТТН
>
> — `spec.md §5, AC-23, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Сторінка `orders/page.tsx`: `DataList` за номером, `StatusBadge` оплати й доставки, пошук за ТТН (GET), кнопка «Нове» — `src/app/(app)/orders/page.tsx`.
- [ ] Стани: loading, empty, search-empty, search-multi, cancelled, error — `src/app/(app)/orders/`.
- [ ] e2e `orders-list.spec.ts`: AC-23 (два замовлення з однаковою ТТН показані обидва), скасоване з бейджем — `tests/e2e/orders-list.spec.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| ТТН не знайдено | «За ТТН нічого не знайдено» (`EmptyState`), а не порожня таблиця. |
| Скасоване замовлення | Рядок із бейджем «скасовано», номер лишається (AC-65 бачать користувачі). |
| Замовлення без клієнта чи без ТТН | Показується «—», рядок не ламається. |

## Definition of Done

- [ ] e2e `orders-list.spec.ts` проходить на двох розмірах.
- [ ] `npm run build`, `npm run lint` чисті.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
