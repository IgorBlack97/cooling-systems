---
id: T16
title: "Реалізувати читання замовлень, налаштування (коефіцієнт, ціна грама) і джерела замовлень"
layer: "app"
deps: ["T1", "T9", "T13"]
blocks: ["T17", "T21", "T29", "T31", "T33", "T34", "T35"]
acs: ["AC-23", "AC-37", "AC-48", "AC-62", "AC-63", "AC-64", "AC-76"]
files_hint: ["src/modules/orders/app/settings.ts", "src/modules/orders/app/sources.ts", "src/modules/orders/app/queries.ts", "src/modules/orders/app/index.ts", "src/modules/orders/domain/source-name.ts", "src/modules/orders/infra/settings-repo.ts", "src/modules/orders/infra/sources-repo.ts", "src/modules/orders/infra/orders-repo.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T16 — Реалізувати читання замовлень, налаштування (коефіцієнт, ціна грама) і джерела замовлень

## Place in the sequence

- **Blocked by:** T1 — Налаштувати спільну основу БД: FK, UnitOfWork, UUIDv7, цілочисельне округлення, T9 — Реалізувати в domain замовлень розрахунок друку, собівартості, прибутку й виплати та валідацію сум, T13 — Реалізувати сценарії складу: партії, залишки, пропозиція FIFO, розподіл і звільнення компонентів · **Blocks:** T17 — Реалізувати створення замовлення в одній транзакції: розподіл за FIFO, знімок грошей, виплата, номер, T21 — Реалізувати панель керування: комплекти за пресетами, закінчується, закуплено й продано, T29 — Збудувати список замовлень SCR-05 з пошуком за ТТН, T31 — Збудувати картку замовлення SCR-07: статуси оплати й доставки, перенесені, скасовані, збиток, T33 — Збудувати екран виплат SCR-08: баланс Батька, віддано/не віддано, очікувані, коригування, борг, T34 — Збудувати екран налаштувань SCR-09: коефіцієнт податку й ціна грама, T35 — Збудувати екрани довідників SCR-10 і запису довідника SCR-11 · **Wave:** 6, стартує після завершення T1, T9, T13 (найдовший ланцюг до цієї задачі).
- **Lane:** ділить файли з T17 (`src/modules/orders/app/index.ts`); T18 (`src/modules/orders/app/index.ts`); T19 (`src/modules/orders/app/index.ts`); T20 (`src/modules/orders/app/index.ts`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> **As a** Власник
> **I want** змінювати коефіцієнт податку й ціну грама друку в налаштуваннях
> **So that** нові замовлення враховують актуальні значення, а вже створені не змінюються
>
> — `spec.md §4, US-12, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає модулю `orders` читальну частину (список із пошуком за ТТН, картка, суми продажу), налаштування й довідник джерел.

## Inlined context

> ```text
>     Owner->>web: змінює коефіцієнт податку або ціну грама
>     web->>orders: зберегти налаштування
>     alt коефіцієнт не більший за нуль, більший за одиницю або понад два знаки після коми
>         orders-->>web: помилка, коефіцієнт більший за нуль, не більший за одиницю, до двох знаків
>         web-->>Owner: пояснення біля поля
>     else ціна грама не число, менша за нуль або понад два знаки після коми
>         orders-->>web: помилка, ціна грама число не менше нуля з точністю до копійки
>         web-->>Owner: пояснення біля поля
>     else значення правильні
>         orders->>db: пише нові налаштування
>         Note over orders,db: persists settings (tax coefficient, price per gram), existing orders keep their own snapshots
>         orders-->>web: налаштування збережені
>         web-->>Owner: нові значення діють для нових замовлень
>     end
>     Note over Owner,db: Постумова: раніше створені замовлення не перераховані
> ```
>
> — `sad.md §6 Runtime view, Flow 11, abridged` · full text: [sad.md](../sad.md)

**Межа модулів:**

> - Нових учасників, яких не було в §5, немає. Потік 12 відносить джерела замовлень до `orders`, а решту довідників до `inventory`, як у §5.
>
> — `sad.md §6 Runtime view, Позначки для design, verbatim` · full text: [sad.md](../sad.md)

> `orders` | domain, app, infra | замовлення, джерела, налаштування (коефіцієнт, ціна грама), статуси, скасування, збиток, знімки грошей
>
> — `ADR-0009 §Decision outcome, module table, abridged` · full text: [ADR-0009](../adr/0009-split-modules-into-inventory-orders-payouts-dashboard-import-and-auth.md)

**Hard rule (конвенції проєкту):**

> - [`CLAUDE.md`](../../../CLAUDE.md) і [`docs/architecture-map.md`](../../architecture-map.md): бізнес-правила лише в `domain`; гроші цілі копійки без чисел із плаваючою комою; єдиний тип помилки `AppError` із `code` і `message`; ідентифікатори генерує застосунок (UUIDv7), номер замовлення окреме поле; персистентність лише через `infra` модуля; міжмодульні виклики лише через публічний `app` іншого модуля, без подій; міграції зворотні або ідемпотентні.
>
> — `sad.md §2 Constraints, Conventions, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

Читає й пише (таблиці створені в T5; лише читання схеми):

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `id` | INTEGER | PK, CHECK `id = 1` | один рядок |
> | `tax_coeff_hundredths` | INTEGER | NOT NULL, CHECK `BETWEEN 1 AND 100` | 93 = 0,93; > 0 і ≤ 1, два знаки (AC-48) |
> | `price_per_gram_kop` | INTEGER | NOT NULL, CHECK `>= 0` | AC-48 |
> | `updated_at` | TEXT | NOT NULL | |
>
> — `data-model.md §Entities, settings, abridged` · full text: [data-model.md](../data-model.md)

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `id` | TEXT | PK, UUIDv7 | |
> | `order_number` | INTEGER | NOT NULL, UNIQUE, CHECK `> 0` | найбільший виданий + 1 в одній транзакції; номер не повторюється (замовлення не видаляються) |
> | `origin` | TEXT | NOT NULL DEFAULT 'system', CHECK IN (`system`, `imported`) | `imported` не перераховується й не скасовується (ADR-0005, AC-52) |
> | `source_id` | TEXT | NOT NULL, FK → `order_sources(id)` | AC-09 |
> | `customer_name` | TEXT | NULL | ім'я клієнта, необов'язкове; телефону й адреси немає (spec §6.1) |
> | `tracking_number` | TEXT | NULL | ТТН, не унікальна (AC-23) |
> | `payment_status` | TEXT | NOT NULL DEFAULT 'unpaid', CHECK IN (`unpaid`, `paid`) | |
> | `delivery_status` | TEXT | NOT NULL DEFAULT 'not_shipped', CHECK IN (`not_shipped`, `shipped`, `received`) | |
> | `cancelled_at` | TEXT | NULL | NOT NULL = скасовано; не окремий статус доставки (CONTEXT) |
> | `loss_kop` | INTEGER | NULL, CHECK `>= 0` | збиток скасованого; «лише для скасованого» тримає `domain` |
> | `sale_amount_kop` | INTEGER | NOT NULL, CHECK `>= 0` | |
> | `net_profit_kop` | INTEGER | NOT NULL | може бути від'ємним (збиткове замовлення); 0 для скасованого (AC-29) |
> | `payout_kop` | INTEGER | NOT NULL, CHECK `>= 0` | `max(0, прибуток − 10 000)`, 0 для скасованого |
>
> Лише читання; запис замовлень — T17–T20.
>
> — `data-model.md §Entities, orders, abridged` · full text: [data-model.md](../data-model.md)

> Ті самі колонки, що `stores`: `id`, `name` (унікальна серед активних), `archived_at`, `created_at`, `updated_at`. **Access patterns:** `uq_order_sources_active_name`.
>
> — `data-model.md §Entities, order_sources, verbatim` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Публічний `app` модуля `orders` — читальна частина (для сторінок, `dashboard`, `import`):

- `getSettings()` → `{ taxCoeffHundredths, pricePerGramKop }`; `saveSettings({ taxCoeff, pricePerGram })` — коди `validation.tax_coeff`, `validation.price_per_gram`.
- Джерела: `listSources`, `createSource`, `renameSource`, `archiveSource`, `deleteSource` — коди `validation.name`, `catalog.in_use`.
- `listOrders({ trackingNumber? })` (усі замовлення за ТТН, AC-23; перенесені й нові однаково), `getOrder(id)` (із складом і розподілами через `inventory`), `getOrderSummaries(ids)` (номер, клієнт для SCR-08), `getSalesTotals()` → `{ soldKop, paidKop }` без скасованих (AC-37).

## Acceptance criteria

### AC-23 — happy path

> **Given** один клієнт замовив дві системи охолодження
> **When** Власник створює два окремі замовлення й вносить в обидва однакову ТТН
> **Then** система приймає обидва замовлення з однаковою ТТН і показує обидва за цією ТТН
>
> — `spec.md §5, AC-23, verbatim` · full text: [spec.md](../spec.md)

### AC-37 — cross-context

> **Given** одне замовлення скасовано, а за ним внесено збиток скасованого замовлення
> **When** Користувач дивиться суму, на яку продано
> **Then** скасоване замовлення не входить у цю суму, а збиток на панелі не показується
>
> — `spec.md §5, AC-37, verbatim` · full text: [spec.md](../spec.md)

### AC-48 — error

> **Given** Власник змінює коефіцієнт податку
> **When** він вводить значення, що не більше нуля, більше одиниці або має більше двох знаків після коми
> **Then** система блокує збереження й пояснює, що коефіцієнт має бути більшим за нуль, не більшим за одиницю й мати не більше двох знаків після коми
>
> — `spec.md §5, AC-48, verbatim` · full text: [spec.md](../spec.md)

### AC-62 — happy path

> **Given** Користувач відкрив довідники
> **When** він створює пресет «4 кулери й контролер», нове джерело замовлень і новий магазин закупівлі
> **Then** система зберігає їх і пропонує у виборі нових замовлень і партій
>
> — `spec.md §5, AC-62, verbatim` · full text: [spec.md](../spec.md)

### AC-63 — error

> **Given** Користувач створює або перейменовує запис довідника
> **When** назва порожня або збігається з назвою іншого активного запису того ж довідника
> **Then** система блокує збереження й пояснює, що назва має бути непорожньою та унікальною
>
> — `spec.md §5, AC-63, verbatim` · full text: [spec.md](../spec.md)

### AC-64 — domain invariant

> **Given** джерело, компонент, пресет або магазин уже використані в замовленнях чи партіях
> **When** Користувач архівує цей запис або намагається його видалити
> **Then** система архівує запис, більше не пропонує його у нових замовленнях і партіях, лишає в старих замовленнях і партіях його назву без змін, а видалення такого запису блокує й пояснює, що його можна лише архівувати
>
> — `spec.md §5, AC-64, verbatim` · full text: [spec.md](../spec.md)

### AC-76 — error

> **Given** Власник змінює ціну грама друку
> **When** він вводить значення, що не є числом, менше за нуль або має більше двох знаків після коми
> **Then** система блокує збереження й пояснює, що ціна грама має бути числом не меншим за нуль із точністю до копійки
>
> — `spec.md §5, AC-76, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Репозиторії `settings`, `order_sources`, читальні методи `orders-repo` (список, пошук за ТТН, максимальний номер, суми) — `src/modules/orders/infra/*.ts`.
- [ ] `getSettings`/`saveSettings` через парсери T9; збереження лише змінює рядок `settings`, замовлення не чіпає (AC-48, AC-76) — `settings.ts`.
- [ ] Правила назви джерела (непорожня, унікальна серед активних, архівувати замість видалення використаного) — власний малий `domain/source-name.ts`, бо `orders` не імпортує `inventory` (ADR-0009) — `sources.ts`.
- [ ] `listOrders`/`getOrder`/`getOrderSummaries`: перенесені й нові в одному списку; `getOrder` дістає розподіли через `inventory.app` — `queries.ts`.
- [ ] `getSalesTotals`: `SUM(sale_amount_kop)` без скасованих і окремо оплачені; збиток не повертається (AC-37) — `queries.ts`.
- [ ] Інтеграційні тести AC-23, 37, 48, 62, 63, 64, 76 — `tests/orders-read.test.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| Дві замовлення з однаковою ТТН | `listOrders({ trackingNumber })` повертає обидва (AC-23). |
| Скасоване замовлення | Лишається в списку з номером; у `getSalesTotals` не враховується (AC-37). |
| Коефіцієнт «0,93» → «0,92» | Змінюється лише `settings`; жоден рядок `orders` не оновлюється (T17 перевіряє знімок). |
| Джерело використане в замовленнях | Видалення → `catalog.in_use`, лише архівація. |

## Definition of Done

- [ ] `tests/orders-read.test.ts` проходить.
- [ ] `orders` не імпортує інші модулі напряму — лише їхні `app` (`grep` по `infra`/`domain` порожній).
- [ ] `npm run lint` чисто.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
