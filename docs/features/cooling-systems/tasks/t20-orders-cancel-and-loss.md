---
id: T20
title: "Реалізувати скасування замовлення в будь-якому стані та облік збитку скасованого"
layer: "app"
deps: ["T17"]
blocks: ["T31", "T32", "T37"]
acs: ["AC-29", "AC-32", "AC-33", "AC-52"]
files_hint: ["src/modules/orders/app/cancel-order.ts", "src/modules/orders/app/index.ts", "src/modules/orders/infra/orders-repo.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T20 — Реалізувати скасування замовлення в будь-якому стані та облік збитку скасованого

## Place in the sequence

- **Blocked by:** T17 — Реалізувати створення замовлення в одній транзакції: розподіл за FIFO, знімок грошей, виплата, номер · **Blocks:** T31 — Збудувати картку замовлення SCR-07: статуси оплати й доставки, перенесені, скасовані, збиток, T32 — Додати до картки SCR-07 редагування (повне й часткове) та скасування з підтвердженням, T37 — Додати наскрізні перевірки інваріантів складу, грошей і балансу на послідовностях сценаріїв · **Wave:** 8, стартує після завершення T17 (найдовший ланцюг до цієї задачі).
- **Lane:** ділить файли з T16 (`src/modules/orders/app/index.ts`); T17 (`src/modules/orders/app/index.ts`); T18 (`src/modules/orders/app/index.ts`); T19 (`src/modules/orders/app/index.ts`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> **As a** Власник
> **I want** скасувати замовлення в будь-який момент, зокрема після відправлення чи отримання, і за потреби внести збиток скасованого замовлення
> **So that** компоненти повертаються на склад, виплата за замовленням анулюється, а збиток (наприклад, пошта) видно окремо й він не зачіпає частку Батька
>
> — `spec.md §4, US-08, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає скасування (повернення компонентів у ті самі партії, анулювання виплати без втрати вже відданої суми) і поле збитку скасованого замовлення.

## Inlined context

> ```text
>     Owner->>web: підтверджує скасування замовлення
>     web->>orders: скасувати замовлення
>     orders->>db: відкриває транзакцію на запис
>     alt замовлення перенесене з Excel
>         orders-->>web: помилка, компоненти не прив'язані до партій
>         web-->>Owner: пояснення, що скасування неможливе
>     else замовлення створене системою
>         orders->>inventory: звільнити розподіли замовлення
>         inventory->>db: позначає розподіли звільненими
>         orders->>orders: обнуляє прибуток і виплату, ставить стан скасовано
>         orders->>payouts: анулювати виплату, віддана сума лишається
>         payouts->>db: ставить due нуль, given не чіпає
>         orders->>db: пише стан і підтверджує транзакцію
>         orders-->>web: замовлення скасовано
>         web-->>Owner: картка скасованого, баланс Батька може стати від'ємним
>     end
> ```
> ```
>
> — `sad.md §6 Runtime view, Critical flow 2, abridged` · full text: [sad.md](../sad.md)

> ```text
>     Owner->>web: вносить або змінює збиток замовлення
>     web->>orders: записати збиток
>     orders->>db: пише збиток на замовленні
>     Note over orders,db: persists loss amount on the cancelled order
>     db-->>orders: підтвердження
>     orders-->>web: збиток збережено
>     web-->>Owner: збиток видно на картці скасованого замовлення
> ```
>
> — `sad.md §6 Runtime view, Flow 9, abridged` · full text: [sad.md](../sad.md)

> скасування замовлення (AC-32)
>
> — `ADR-0006 §Decision outcome, abridged` · full text: [ADR-0006](../adr/0006-derive-father-balance-from-due-and-given-amounts.md)

**Hard rule (анулювання виплати):**

> зняття «оплачено» (AC-54), скасування замовлення (AC-32) і зміна суми продажу (AC-57) змінюють лише `due_kop`, а `given_kop` не чіпають.
>
> — `ADR-0006 §Decision outcome, abridged` · full text: [ADR-0006](../adr/0006-derive-father-balance-from-due-and-given-amounts.md)

> - Збиток скасованого — втрата, що виникла через скасоване замовлення (наприклад, вартість пошти); вноситься полем на картці скасованого замовлення й може бути змінена пізніше; не входить у виплату татові й баланс Батька. NOT собівартість і NOT сума, що вираховується з частки Батька.
>
> — `CONTEXT.md §Glossary, Збиток скасованого, verbatim` · full text: [CONTEXT.md](../../../../CONTEXT.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

Пише (лише ці колонки):

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `cancelled_at` | TEXT | NULL | NOT NULL = скасовано; не окремий статус доставки (CONTEXT) |
> | `loss_kop` | INTEGER | NULL, CHECK `>= 0` | збиток скасованого; «лише для скасованого» тримає `domain` |
> | `net_profit_kop` | INTEGER | NOT NULL | може бути від'ємним (збиткове замовлення); 0 для скасованого (AC-29) |
> | `payout_kop` | INTEGER | NOT NULL, CHECK `>= 0` | `max(0, прибуток − 10 000)`, 0 для скасованого |
> | `updated_at` | TEXT | NOT NULL | |
>
> — `data-model.md §Entities, orders, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Публічний `app` модуля `orders` (доповнює T17): `cancelOrder(orderId)`, `setLoss(orderId, rawAmount)`. Коди `AppError`: `order.imported_locked` (AC-52), `order.cancelled`, `validation.loss` (збиток ≥ 0 з точністю до копійки), `order.not_cancelled` (збиток лише для скасованого).

## Acceptance criteria

### AC-29 — happy path

> **Given** відправлене замовлення з комплектом, зібраним із трьох кулерів, контролера й блока живлення
> **When** Власник скасовує замовлення
> **Then** замовлення отримує стан «скасовано», три кулери, контролер і блок живлення повертаються в ті самі партії, звідки їх списано, чистий прибуток і виплата за замовленням стають нулем, а номер замовлення не видається повторно
>
> — `spec.md §5, AC-29, verbatim` · full text: [spec.md](../spec.md)

### AC-32 — domain invariant

> **Given** за відправленим замовленням уже відмічено виплату 681 грн як «віддано»
> **When** Власник скасовує замовлення
> **Then** система анулює виплату за це замовлення, зменшує баланс Батька на 681 грн і, якщо баланс стає від'ємним, показує, що Батько винен Власнику відповідну суму, а не мовчки зменшує баланс
>
> — `spec.md §5, AC-32, verbatim` · full text: [spec.md](../spec.md)

### AC-33 — happy path

> **Given** скасоване замовлення
> **When** Власник вносить збиток скасованого замовлення 150 грн
> **Then** система зберігає збиток на картці скасованого замовлення, дозволяє змінити його пізніше й не враховує його ні у виплаті, ні в балансі Батька
>
> — `spec.md §5, AC-33, verbatim` · full text: [spec.md](../spec.md)

### AC-52 — error

> **Given** перенесене замовлення в будь-якому стані доставки
> **When** Власник намагається скасувати його або змінити склад комплекту
> **Then** система блокує дію й пояснює, що компоненти перенесеного замовлення не прив'язані до партій системи, тож їх не можна повернути на склад; відправити його чи відмітити отримання, оплату або виплату дозволено
>
> — `spec.md §5, AC-52, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `cancelOrder` у `runInTransaction`: `assertCanCancel` (T10), `inventory.releaseAllocations` (ті самі партії), `net_profit_kop = 0`, `payout_kop = 0`, `cancelled_at`, `payouts.syncDue` з `cancelled = true` (AC-29, AC-32) — `src/modules/orders/app/cancel-order.ts`.
- [ ] `setLoss`: лише для скасованого, ціле в копійках, не впливає на виплату й баланс (AC-33) — `cancel-order.ts`.
- [ ] Перенесене замовлення: `order.imported_locked` до будь-яких змін (AC-52) — `cancel-order.ts`.
- [ ] Інтеграційні тести AC-29, 32, 33, 52 і «номер не видається повторно» — `tests/orders-cancel.test.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| Скасування відправленого й отриманого замовлення | Дозволено (AC-29): компоненти повертаються в ті самі партії. |
| Виплата 681 вже «віддано», замовлення скасовують | `due = 0`, `given = 681` лишається; баланс стає від'ємним — це борг Батька, а не мовчазне зменшення (AC-32). |
| Збиток для нескасованого замовлення | `order.not_cancelled`. |
| Повторне скасування | `order.cancelled`, нічого не змінюється. |
| Збиток змінюють пізніше | Дозволено, виплата й баланс не змінюються (AC-33). |

## Definition of Done

- [ ] `tests/orders-cancel.test.ts` проходить; `assertBatchInvariant(db)` зелений.
- [ ] `npm run lint` чисто.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
