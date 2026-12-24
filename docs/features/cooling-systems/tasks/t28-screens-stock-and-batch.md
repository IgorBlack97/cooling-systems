---
id: T28
title: "Збудувати екрани складу SCR-03 і партії SCR-04"
layer: "ui"
deps: ["T13", "T25", "T26"]
blocks: ["T36"]
acs: ["AC-05", "AC-06", "AC-07", "AC-58", "AC-59", "AC-60"]
files_hint: ["src/app/(app)/stock/page.tsx", "src/app/(app)/stock/batches/new/page.tsx", "src/app/(app)/stock/batches/[id]/page.tsx", "src/app/(app)/stock/actions.ts", "tests/e2e/stock.spec.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T28 — Збудувати екрани складу SCR-03 і партії SCR-04

## Place in the sequence

- **Blocked by:** T13 — Реалізувати сценарії складу: партії, залишки, пропозиція FIFO, розподіл і звільнення компонентів, T25 — Створити компоненти відображення: StatusBadge, DataList, Card, StatCard, Money, Skeleton, EmptyState, ConfirmPanel, Tabs, T26 — Збудувати екран входу SCR-01, захист усіх сторінок і дій та /healthz · **Blocks:** T36 — Додати наскрізні тести на двох розмірах екрана й перевірку затримок на тестових обсягах · **Wave:** 6, стартує після завершення T13, T25, T26 (найдовший ланцюг до цієї задачі).
- **Lane:** own lane (спільних файлів з іншими задачами немає).

## Why (user story)

> **As a** Користувач
> **I want** вносити компонент і закупівельну партію з кількістю, ціною за штуку, датою закупівлі (за замовчуванням сьогодні) та магазином
> **So that** склад і сума вкладень оновлюються без ручних розрахунків
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає екрани складу (залишки, партії за FIFO, сума закуплено) і форму партії з блокуванням змін використаної партії.

## Inlined context

**SCR-03 — стани:**

> | State | Trigger / condition | Components | Source-ref |
> |---|---|---|---|
> | default | компоненти із залишком і партіями в порядку FIFO (раніша дата закупівлі, за однакових дат раніше внесена, AC-60); сума закуплено | AppShell, Card, DataList, StatusBadge, Button («Додати партію») | W-03 |
> | loading | читання даних | Skeleton | W-03 |
> | empty | немає жодного компонента | EmptyState, Button («До довідників») | W-03 |
> | exhausted | партія з нульовим залишком лишається в списку з бейджем «вичерпана» (у замовленнях не пропонується, AC-12) | StatusBadge | W-03 |
> | error | збій читання | Alert, Button | W-03 |
>
> — `screens.md §Screens, SCR-03, states, verbatim` · full text: [screens.md](../screens.md)

**SCR-04 — стани:**

> | State | Trigger / condition | Components | Source-ref |
> |---|---|---|---|
> | default (create) | «Додати партію»: компонент, кількість, ціна за штуку, дата (за замовчуванням сьогодні), магазин | FormField, SelectField, NumberField, MoneyField, TextField (date), Button | W-04 |
> | default (edit) | відкрита наявна партія | ті самі | W-04 |
> | loading | збереження | Button (pending) | W-04 |
> | validation | кількість не ціле число більше нуля або ціна від'ємна (AC-06) | FormField (error) | W-04 |
> | blocked-quantity | нова початкова кількість менша за вже списане: «залишок партії не може бути від'ємним» (AC-07) | Alert | W-04 |
> | blocked-used | змінюють ціну чи дату або видаляють використану партію: «партія вже використана в замовленнях» (AC-58); поля ціни й дати показані лише для читання | Alert, MoneyField (disabled) | W-04 |
> | confirm-delete | видалення невикористаної партії: підтвердження на тому самому екрані (AC-59, ux-flows: підтвердження — крок на екрані) | ConfirmPanel | W-04 |
> | empty | N/A: екран форми | | |
> | error | збій запису (AppError) | Alert | W-04 |
>
> — `screens.md §Screens, SCR-04, states, verbatim` · full text: [screens.md](../screens.md)

> ```text
> W-04
> +--------------------------------------------+
> | < Склад      Партія                        |
> | [Alert: ...] (blocked / error)             |
> | Компонент  [Кулер            v]            |
> | Кількість  [20__]  (помилка під полем)     |
> | Ціна за шт [85,00] ₴                       |
> | Дата       [24.12.2026]                    |
> | Магазин    [Rozetka          v]            |
> | [Зберегти]            [Видалити партію]    |
> +--------------------------------------------+
> ```
>
> — `screens.md §Screens, SCR-04, wireframe W-04, verbatim` · full text: [screens.md](../screens.md)

> ```text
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
> — `sad.md §6 Runtime view, Flow 4, зміна партії, abridged` · full text: [sad.md](../sad.md)

**Рішення ADR (Server Actions і сесія в кожній дії):**

> **Chosen:** варіант 1. `target_surfaces: [web-frontend]`. Сторінки є серверними компонентами й читають дані через `app` шар модулів; інтерактивні частини (насамперед SCR-06) є клієнтськими компонентами, що викликають Server Actions. Server Actions є звичайними HTTP POST на сервер, тому **кожна дія сама перевіряє сесію (ADR-0003) і викликає `app` модуля, який валідує вхідні дані**, а не покладається на закритість сторінок. Публічного JSON-API немає; за потреби його можна додати пізніше як тонкі Route Handlers над тими самими use case-ами. Варіант 2 дає надто незручну форму комплектації на телефоні, варіант 3 збільшує поверхню атаки без заявлених клієнтів.
>
> — `ADR-0001 §Decision outcome, verbatim` · full text: [ADR-0001](../adr/0001-render-ui-on-the-server-with-client-islands-and-server-actions.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Server Actions у `stock/actions.ts` (кожна: `requireSession()` → `inventory.app`): `addBatchAction`, `updateBatchAction`, `deleteBatchAction`. Читання: `getStock()`, `listComponents`, `listStores` (T13/T14). Помилки `batch.negative_remaining`, `batch.used`, `validation.*` показуються біля поля або `Alert`.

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

- [ ] Сторінка складу SCR-03: компоненти із залишком, партії в порядку FIFO, сума закуплено, бейдж «вичерпана», стани loading/empty/exhausted/error — `stock/page.tsx`.
- [ ] Форма партії SCR-04 (створення й редагування): компонент, кількість, ціна, дата (за замовчуванням сьогодні), магазин; стани validation, blocked-quantity, blocked-used (поля ціни й дати лише для читання), confirm-delete (`ConfirmPanel`) — `stock/batches/**`.
- [ ] Server Actions додавання, зміни, видалення партії — `stock/actions.ts`.
- [ ] e2e `stock.spec.ts`: AC-05 (20 шт × 85 грн → +1 700 грн), AC-06, AC-07, AC-58, AC-59 на двох розмірах.

## Edge cases

| Case | Behaviour |
|---|---|
| Додають кулери 20 шт по 85 грн | Залишок і «закуплено» збільшуються на 1 700 грн (AC-05). |
| Змінюють ціну партії, з якої списували | Поля ціни й дати лише для читання, `Alert` «партія вже використана» (AC-58). |
| Партія з нульовим залишком | Лишається в списку з бейджем «вичерпана». |
| Видалення невикористаної партії | Спершу `ConfirmPanel`; без підтвердження нічого не видаляється (AC-59). |

## Definition of Done

- [ ] e2e `stock.spec.ts` проходить на 360 px і 1 280 px.
- [ ] Кожна Server Action починається з `requireSession()`.
- [ ] `npm run build`, `npm run lint` чисті.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
