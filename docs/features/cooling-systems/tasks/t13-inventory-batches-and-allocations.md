---
id: T13
title: "Реалізувати сценарії складу: партії, залишки, пропозиція FIFO, розподіл і звільнення компонентів"
layer: "app"
deps: ["T1", "T6", "T7"]
blocks: ["T16", "T17", "T21", "T23", "T28"]
acs: ["AC-05", "AC-06", "AC-07", "AC-11", "AC-12", "AC-58", "AC-59", "AC-60"]
files_hint: ["src/modules/inventory/app/batches.ts", "src/modules/inventory/app/stock.ts", "src/modules/inventory/app/allocate.ts", "src/modules/inventory/app/index.ts", "src/modules/inventory/infra/batches-repo.ts", "src/modules/inventory/infra/allocations-repo.ts"]
owner: "Igor Black"
estimate: "L"
context_budget: "L"   # justified: вісім AC одного агрегата `batches` з однією транзакційною межею (ADR-0004/0008); розподіл і партії не можна розвести, не розривши інваріант
status: "done"
step: "COMMIT"
---

# T13 — Реалізувати сценарії складу: партії, залишки, пропозиція FIFO, розподіл і звільнення компонентів

## Place in the sequence

- **Blocked by:** T1 — Налаштувати спільну основу БД: FK, UnitOfWork, UUIDv7, цілочисельне округлення, T6 — Перенести міграції 04 (розподіли) і 05 (виплати) у живий каталог і описати схему Drizzle, T7 — Реалізувати в domain складу правила партій, залишку й розподілу за FIFO · **Blocks:** T16 — Реалізувати читання замовлень, налаштування (коефіцієнт, ціна грама) і джерела замовлень, T17 — Реалізувати створення замовлення в одній транзакції: розподіл за FIFO, знімок грошей, виплата, номер, T21 — Реалізувати панель керування: комплекти за пресетами, закінчується, закуплено й продано, T23 — Реалізувати команду разового перенесення з Excel: пробний прогін, звіт, запис в одній транзакції, T28 — Збудувати екрани складу SCR-03 і партії SCR-04 · **Wave:** 5, стартує після завершення T1, T6, T7 (найдовший ланцюг до цієї задачі).
- **Lane:** ділить файли з T14 (`src/modules/inventory/app/index.ts`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> **As a** Користувач
> **I want** вносити компонент і закупівельну партію з кількістю, ціною за штуку, датою закупівлі (за замовчуванням сьогодні) та магазином
> **So that** склад і сума вкладень оновлюються без ручних розрахунків
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає сценарії складу: внести партію, змінити чи видалити її, побачити залишок і суму закуплено, запропонувати й виконати розподіл за FIFO та звільнити його.

## Inlined context

> ```text
>     User->>web: вносить партію: компонент, кількість, ціна, магазин, дата
>     web->>inventory: додати партію
>     alt кількість не ціле число більше нуля або ціна від'ємна
>         inventory-->>web: помилка валідації з назвою поля
>         web-->>User: пояснення біля поля, партію не збережено
>     else дані правильні
>         inventory->>db: пише партію з початковою кількістю й датою закупівлі
>         Note over inventory,db: persists batch (component, store, date, quantity, price), informs index by component and date for FIFO
>         db-->>inventory: підтвердження
>         inventory-->>web: партію додано
>         web-->>User: оновлені залишок компонента й сума закуплено
>     end
>     User->>web: змінює або видаляє наявну партію
>     web->>inventory: змінити партію
>     inventory->>db: читає розподіли партії
>     db-->>inventory: скільки вже списано й чи були розподіли
>     alt нова початкова кількість менша за вже списане
>         inventory-->>web: помилка, залишок партії не може бути від'ємним
>         web-->>User: пояснення, партію не змінено
>     else партія вже використана, змінюють ціну чи дату або видаляють
>         inventory-->>web: помилка, ціну й дату використаної партії змінити не можна, видалити теж
>         web-->>User: пояснення, партію не змінено
>     else партія не використана
>         inventory->>db: пише нову ціну чи дату або видаляє партію
>         Note over inventory,db: persists batch change, sum purchased and FIFO order are derived on read
>         inventory-->>web: збережено
>         web-->>User: перераховані сума закуплено й порядок партій за FIFO
>     end
>     Note over User,db: Постумова: залишок партії не від'ємний, використана партія зберігає ціну й дату
> ```
>
> — `sad.md §6 Runtime view, Flow 4, abridged` · full text: [sad.md](../sad.md)

> ```text
>     orders->>inventory: розподілити компоненти в цій самій транзакції
>     alt залишку не вистачає
>         inventory-->>orders: помилка з кількістю, якої бракує
>         orders->>db: скасовує транзакцію
>         orders-->>web: помилка AppError
> ```
>
> — `sad.md §6 Runtime view, Critical flow 1, розподіл, abridged` · full text: [sad.md](../sad.md)

**Рішення ADR (транзакція між модулями):**

> **Chosen:** варіант 1. Тип `UnitOfWork` живе в `src/shared/db` і приховує драйвер. Сценарій у `orders` відкриває транзакцію як `BEGIN IMMEDIATE` (одразу бере блокування на запис) і викликає `inventory.app.*(uow, …)` та `payouts.app.*(uow, …)`; репозиторії в `infra` приймають `uow`. Напрямок залежностей один: `orders` → `inventory`, `orders` → `payouts`; `payouts` не імпортує `orders`, а отримує факти (сума виплати, оплачено, скасовано). Усередині транзакції все синхронне: тривалі й асинхронні дії (хешування пароля, мережа) виконуються поза нею. Помилка `AppError` скасовує всю транзакцію. Варіант 2 розмиває межу «правила складу ≠ правила виплат», яку закладено на каркасі (ADR проєкту 0002).
>
> — `ADR-0008 §Decision outcome, verbatim` · full text: [ADR-0008](../adr/0008-share-one-transaction-across-modules-through-a-unit-of-work.md)

**Hard rule (ADR-0004):**

> Таблиці `batches` і `allocations` належать модулю `inventory`.
>
> …
>
> Перевірку «залишок не від'ємний» (AC-10) виконує `domain` у тій самій транзакції (SQLite не вміє CHECK між таблицями).
>
> — `ADR-0004 §Decision outcome, abridged` · full text: [ADR-0004](../adr/0004-derive-batch-remaining-from-allocation-rows.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

Читає й пише (таблиці створені в T5/T6; лише читання схеми):

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `component_id` | TEXT | NOT NULL, FK → `components(id)` | |
> | `store_id` | TEXT | NULL, FK → `stores(id)` | нова партія вимагає магазин (`domain`); NULL лише для перенесених, якщо в таблиці його немає (TBD-1) |
> | `purchase_date` | TEXT | NOT NULL | `YYYY-MM-DD`, за замовчуванням «сьогодні» вставляє застосунок |
> | `initial_quantity` | INTEGER | NOT NULL, CHECK `> 0` | AC-06 |
> | `unit_price_kop` | INTEGER | NOT NULL, CHECK `>= 0` | AC-06; після першого розподілу не змінюється (`domain`, AC-58) |
> | `consumed_before_import` | INTEGER | NOT NULL DEFAULT 0, CHECK `>= 0 AND <= initial_quantity` | «списано до системи» лише для перенесених (ADR-0004, AC-58 для перенесених) |
>
> — `data-model.md §Entities, batches, abridged` · full text: [data-model.md](../data-model.md)

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `id` | TEXT | PK, UUIDv7 | |
> | `order_id` | TEXT | NOT NULL, FK → `orders(id)` | **не** `order_items`: рядки складу переписуються, а звільнені розподіли мусять пережити це (AC-58) |
> | `batch_id` | TEXT | NOT NULL, FK → `batches(id)` | |
> | `quantity` | INTEGER | NOT NULL, CHECK `> 0` | |
> | `unit_price_kop` | INTEGER | NOT NULL, CHECK `>= 0` | знімок ціни партії на момент розподілу (ADR-0004) |
> | `released_at` | TEXT | NULL | NOT NULL = звільнено (скасування чи зміна складу); рядок не видаляється |
> | `created_at` | TEXT | NOT NULL | |
>
> — `data-model.md §Entities, allocations, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Публічний `app` модуля `inventory` (`src/modules/inventory/app/index.ts`; його викликають `orders`, `dashboard`, `import` і сторінки):

- `addBatch({ componentId, storeId, purchaseDate?, quantity, unitPrice })`, `updateBatch(id, changes)`, `deleteBatch(id)`.
- `getStock(): StockOverview` — за компонентами: залишок, партії у порядку FIFO, сума закуплено (початкова кількість × ціна всіх партій), порогу; читає `dashboard` і SCR-03.
- `suggestAllocation(componentId, quantity, picks?)` → `AllocationPlan` (без запису).
- `allocate(uow, orderId, items)` → `{ lines, costKop }` і `releaseAllocations(uow, orderId)` — лише всередині транзакції `orders` (ADR-0008).
- Коди `AppError`: `validation.quantity`, `validation.unit_price`, `batch.negative_remaining`, `batch.used`, `stock.insufficient`.

## Acceptance criteria

### AC-05 — happy path

> **Given** Користувач відкрив склад
> **When** він вносить кулери з кількістю 20 і ціною 85 грн за штуку із вказаним магазином закупівлі й датою закупівлі
> **Then** система створює нову партію із залишком 20 і датою закупівлі та збільшує залишок компонента та суму закуплено (суму вкладень) на 1 700 грн
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

### AC-06 — error

> **Given** Користувач вносить нову партію
> **When** кількість не є цілим числом більшим за нуль або ціна від'ємна
> **Then** система блокує збереження й пояснює, що кількість має бути цілим числом більше нуля, а ціна не може бути від'ємною
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

### AC-07 — domain invariant

> **Given** з партії вже списано 8 штук
> **When** Користувач змінює початкову кількість партії на 5
> **Then** система блокує зміну й пояснює, що залишок партії не може бути від'ємним
>
> — `spec.md §5, AC-07, verbatim` · full text: [spec.md](../spec.md)

### AC-11 — happy path

> **Given** на складі кулери зі старішої та новішої партій із залишком
> **When** Власник обирає для замовлення не найстаршу партію
> **Then** система приймає вибір і рахує собівартість за обраною партією, хоча старішу вона пропонувала першою
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

### AC-12 — cross-context

> **Given** одна партія кулерів вичерпана, друга має залишок 1, а третя — залишок 5 штук
> **When** Власник створює замовлення, якому потрібно 3 кулери, і обирає партію із залишком 1
> **Then** система не пропонує вичерпану партію й підказує добрати бракуючі 2 штуки з іншої партії з залишком
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

### AC-58 — domain invariant

> **Given** з партії коли-небудь списано хоча б одну штуку, навіть якщо потім замовлення скасовано й штуку повернено в партію
> **When** Користувач змінює ціну за штуку чи дату закупівлі цієї партії або намагається її видалити
> **Then** система блокує дію й пояснює, що партія вже використана в замовленнях, тому її ціну й дату закупівлі не можна змінити, а саму партію не можна видалити; для перенесеної партії «списано» означає різницю між початковою кількістю й залишком, записану в таблиці
>
> — `spec.md §5, AC-58, verbatim` · full text: [spec.md](../spec.md)

### AC-59 — happy path

> **Given** партія, з якої ніколи нічого не списувалось
> **When** Користувач змінює ціну за штуку з 85 грн на 90 грн або дату закупівлі
> **Then** система зберігає нову ціну чи дату й перераховує суму закуплено (суму вкладень) і порядок партій за FIFO; видалення такої партії теж дозволено
>
> — `spec.md §5, AC-59, verbatim` · full text: [spec.md](../spec.md)

### AC-60 — domain invariant

> **Given** партія A кулерів із датою закупівлі 1 грудня, внесена сьогодні, і партія B із датою закупівлі 10 грудня, внесена вчора
> **When** Власник створює замовлення, не обираючи партію вручну
> **Then** система пропонує першою партію A, бо старша та, що має ранішу дату закупівлі, а за однакових дат — та, що внесена раніше
>
> — `spec.md §5, AC-60, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Репозиторії партій і розподілів (залишок = початкова − списано до системи − активні розподіли; «коли-небудь списували» = наявність рядка) — `src/modules/inventory/infra/*.ts`.
- [ ] `addBatch`/`updateBatch`/`deleteBatch` із правилами T7; дата за замовчуванням «сьогодні» за `Europe/Kyiv`, ISO `YYYY-MM-DD` — `batches.ts`.
- [ ] `getStock` (залишки, FIFO-порядок, сума закуплено; вичерпані партії лишаються в списку) — `stock.ts`.
- [ ] `suggestAllocation` (читання) і `allocate` (запис розподілів зі знімком ціни) через `domain.planAllocation`; нестача → `stock.insufficient` — `allocate.ts`.
- [ ] `releaseAllocations`: ставить `released_at` на активні розподіли замовлення, нічого не видаляє — `allocate.ts`.
- [ ] Інтеграційні тести AC-05…AC-07, 11, 12, 58, 59, 60 і `assertBatchInvariant` після кожного сценарію — `tests/inventory.test.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| Змінюють початкову кількість партії на меншу за списане | `batch.negative_remaining` із поясненням (AC-07), партія не змінена. |
| Видаляють або змінюють ціну/дату партії, з якої коли-небудь списували (навіть після скасування замовлення) | `batch.used` (AC-58). |
| Нова партія без магазину | `validation.store` (магазин обов'язковий для нових партій; NULL лише для перенесених, TBD-1). |
| Дві партії однієї дати | Порядок за UUIDv7 (AC-60). |
| Звільнення розподілів двічі | Друге звільнення нічого не змінює (ідемпотентно). |

## Definition of Done

- [ ] `tests/inventory.test.ts` проходить; після кожного сценарію `assertBatchInvariant(db)` зелений.
- [ ] Модуль не імпортує `orders`/`payouts` (перевірка `grep`).
- [ ] `npm run lint` чисто.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
