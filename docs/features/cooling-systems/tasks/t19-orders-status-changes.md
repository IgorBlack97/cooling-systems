---
id: T19
title: "Реалізувати зміну статусів оплати й доставки з синхронізацією виплати"
layer: "app"
deps: ["T17"]
blocks: ["T31", "T37"]
acs: ["AC-20", "AC-24", "AC-51", "AC-54", "AC-55", "AC-56", "AC-71", "AC-72"]
files_hint: ["src/modules/orders/app/change-status.ts", "src/modules/orders/app/index.ts", "src/modules/orders/infra/orders-repo.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T19 — Реалізувати зміну статусів оплати й доставки з синхронізацією виплати

## Place in the sequence

- **Blocked by:** T17 — Реалізувати створення замовлення в одній транзакції: розподіл за FIFO, знімок грошей, виплата, номер · **Blocks:** T31 — Збудувати картку замовлення SCR-07: статуси оплати й доставки, перенесені, скасовані, збиток, T37 — Додати наскрізні перевірки інваріантів складу, грошей і балансу на послідовностях сценаріїв · **Wave:** 8, стартує після завершення T17 (найдовший ланцюг до цієї задачі).
- **Lane:** ділить файли з T16 (`src/modules/orders/app/index.ts`); T17 (`src/modules/orders/app/index.ts`); T18 (`src/modules/orders/app/index.ts`); T20 (`src/modules/orders/app/index.ts`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> **As a** Власник
> **I want** окремо відмічати оплату («не оплачено», «оплачено») і доставку («не відправлено», «відправлено», «отримано»), вносити ТТН, а до відправлення редагувати й скасовувати замовлення
> **So that** статуси й помилки виправляються в системі, а не кольором клітинок, і накладений платіж (відправлено, але не оплачено) обліковується правильно
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає окремі зміни оплати й доставки, накладений платіж, ТТН (необов'язкову) і правильну синхронізацію виплати при відмітці й знятті «оплачено».

## Inlined context

> ```text
>     orders->>db: відкриває транзакцію на запис і читає замовлення
>     alt доставку відмічають отриманою без відправлення
>         orders-->>web: помилка, спершу замовлення має бути відправлене
>         web-->>Owner: пояснення, статус не змінено
>     else знімають відправлено чи оплачено в отриманого замовлення
>         orders-->>web: помилка, для отриманого замовлення відмітки не знімаються
>         web-->>Owner: пояснення, статус не змінено
>     else відмічають відправлено, ТТН за бажанням
>         orders->>db: пише доставку й ТТН, оплата не змінюється
>         Note over orders,db: persists delivery status and tracking number, a repeated tracking number is allowed
>         orders-->>web: доставка оновлена
>     else відправлено повертають у не відправлено
>         orders->>db: пише доставку, ТТН зберігається
>         orders-->>web: замовлення знову можна редагувати й скасовувати
>     else відмічають оплачено, уперше чи знову
>         orders->>payouts: виплата належить
>         payouts->>db: ставить належне, віддана раніше сума лишається й зараховується
>         Note over payouts,db: persists payout due, amount still owed is due minus given
>         orders->>db: пише оплату
>         orders-->>web: оплату відмічено
>     else знімають оплачено
>         orders->>payouts: виплата перестає належати
>         payouts->>db: обнуляє належне, віддану суму лишає окремим рядком у балансі
>         Note over payouts,db: persists payout not due and given status back to not given
>         orders->>db: пише оплату
>         orders-->>web: оплату знято
>     end
>     Note over orders,db: перенесене замовлення міняє статуси так само, суми й собівартість не перераховуються
>     web-->>Owner: оновлена картка замовлення
> ```
>
> — `sad.md §6 Runtime view, Flow 7, abridged` · full text: [sad.md](../sad.md)

**Hard rule (виплата):**

> Повторне «оплачено» (AC-71) повертає `due_kop` і погашає різницю сама.
>
> — `ADR-0006 §Decision outcome, abridged` · full text: [ADR-0006](../adr/0006-derive-father-balance-from-due-and-given-amounts.md)

**Hard rule (конвенції проєкту):**

> - [`CLAUDE.md`](../../../CLAUDE.md) і [`docs/architecture-map.md`](../../architecture-map.md): бізнес-правила лише в `domain`; гроші цілі копійки без чисел із плаваючою комою; єдиний тип помилки `AppError` із `code` і `message`; ідентифікатори генерує застосунок (UUIDv7), номер замовлення окреме поле; персистентність лише через `infra` модуля; міжмодульні виклики лише через публічний `app` іншого модуля, без подій; міграції зворотні або ідемпотентні.
>
> — `sad.md §2 Constraints, Conventions, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

Пише (лише ці колонки):

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `tracking_number` | TEXT | NULL | ТТН, не унікальна (AC-23) |
> | `payment_status` | TEXT | NOT NULL DEFAULT 'unpaid', CHECK IN (`unpaid`, `paid`) | |
> | `delivery_status` | TEXT | NOT NULL DEFAULT 'not_shipped', CHECK IN (`not_shipped`, `shipped`, `received`) | |
> | `updated_at` | TEXT | NOT NULL | |
>
> — `data-model.md §Entities, orders, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Публічний `app` модуля `orders` (доповнює T17): `setPayment(orderId, paid)`, `setDelivery(orderId, status, trackingNumber?)`. Коди `AppError`: `order.not_shipped` (AC-24), `order.received_locked` (AC-56), `order.cancelled`. Кожна функція в `runInTransaction`: пише статус і викликає `payouts.syncDue`.

## Acceptance criteria

### AC-20 — happy path

> **Given** замовлення з накладеним платежем, ще не оплачене
> **When** Власник вносить ТТН і відмічає доставку «відправлено»
> **Then** система зберігає ТТН, показує доставку «відправлено», а оплату лишає «не оплачено», доки Власник пізніше не відмітить «оплачено»
>
> — `spec.md §5, AC-20, verbatim` · full text: [spec.md](../spec.md)

### AC-24 — error

> **Given** замовлення ще не відправлене
> **When** Власник відмічає доставку «отримано»
> **Then** система блокує дію й пояснює, що спершу замовлення має бути відправлене
>
> — `spec.md §5, AC-24, verbatim` · full text: [spec.md](../spec.md)

### AC-51 — domain invariant

> **Given** перенесене замовлення, яке відправлене, але не оплачене, з виплатою 500 грн «не віддано»
> **When** Власник відмічає його «оплачено» й виплату «віддано»
> **Then** система зберігає нові статуси, а собівартість, коефіцієнт податку й суму виплати лишає такими, як перенесено, без перерахунку
>
> — `spec.md §5, AC-51, verbatim` · full text: [spec.md](../spec.md)

### AC-54 — domain invariant

> **Given** відправлене замовлення помилково відмічене «оплачено», а виплату за ним 681 грн уже відмічено «віддано»
> **When** Власник знімає відмітку «оплачено»
> **Then** система повертає оплату в «не оплачено», виплата перестає належати, а 681 грн відображається окремим рядком у балансі Батька (як у AC-32), а не зникає мовчки; статус виплати повертається до «не віддано» (AC-71)
>
> — `spec.md §5, AC-54, verbatim` · full text: [spec.md](../spec.md)

### AC-55 — domain invariant

> **Given** замовлення відмічене «відправлено», але ще не «отримано»
> **When** Власник помилкову відмітку «відправлено» змінює назад на «не відправлено»
> **Then** система зберігає внесену ТТН, замовлення знову можна редагувати й скасовувати з поверненням компонентів у ті самі партії
>
> — `spec.md §5, AC-55, verbatim` · full text: [spec.md](../spec.md)

### AC-56 — error

> **Given** замовлення вже «отримано»
> **When** Власник намагається зняти відмітку «відправлено» чи «оплачено»
> **Then** система блокує дію й пояснює, що для отриманого замовлення такі відмітки не знімаються
>
> — `spec.md §5, AC-56, verbatim` · full text: [spec.md](../spec.md)

### AC-71 — domain invariant

> **Given** виплата 681 грн була «віддано», Власник зняв з замовлення «оплачено» (AC-54), і 681 грн лишились окремим рядком у балансі Батька
> **When** Власник знову відмічає замовлення «оплачено»
> **Then** виплата 681 грн має статус «не віддано» й знову належить Батькові, а віддана раніше сума зараховується автоматично, тож сума, що ще належить за цією виплатою, дорівнює 0 грн
>
> — `spec.md §5, AC-71, verbatim` · full text: [spec.md](../spec.md)

### AC-72 — happy path

> **Given** замовлення продане за готівку або в магазині й не має накладної
> **When** Власник відмічає доставку «відправлено», а потім «отримано», не вносячи ТТН
> **Then** система приймає обидві відмітки без ТТН
>
> — `spec.md §5, AC-72, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `setDelivery`: `applyDelivery` із T10, ТТН зберігається разом із відміткою «відправлено», оплата не змінюється (AC-20); без ТТН дозволено (AC-72); повернення в «не відправлено» зберігає ТТН (AC-55) — `src/modules/orders/app/change-status.ts`.
- [ ] `setPayment`: `applyPayment` із T10 + `payouts.syncDue` з новими фактами (AC-54, AC-71) — `change-status.ts`.
- [ ] Перенесене замовлення міняє статуси так само, суми й собівартість не перераховуються (AC-51) — `change-status.ts`.
- [ ] Інтеграційні тести AC-20, 24, 51, 54, 55, 56, 71, 72 — `tests/orders-status.test.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| «Отримано» без «відправлено» | `order.not_shipped`, статус не змінено (AC-24). |
| Зняття «оплачено» в отриманого замовлення | `order.received_locked` (AC-56). |
| Зняли «оплачено» при виплаті «віддано» 681 | `due = 0`, `is_given = false`, `given = 681` лишається окремим рядком балансу (AC-54). |
| Знову відмітили «оплачено» | Виплата «не віддано», належне 681, залишок належного 0 (AC-71). |
| Одна ТТН у двох замовленнях | Приймається (AC-23, T16). |

## Definition of Done

- [ ] `tests/orders-status.test.ts` проходить.
- [ ] `npm run lint` чисто.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
