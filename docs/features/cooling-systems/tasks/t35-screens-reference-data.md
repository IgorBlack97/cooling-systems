---
id: T35
title: "Збудувати екрани довідників SCR-10 і запису довідника SCR-11"
layer: "ui"
deps: ["T14", "T16", "T25", "T26"]
blocks: ["T36"]
acs: ["AC-38", "AC-62", "AC-63", "AC-64", "AC-73", "AC-74"]
files_hint: ["src/app/(app)/reference/page.tsx", "src/app/(app)/reference/[kind]/new/page.tsx", "src/app/(app)/reference/[kind]/[id]/page.tsx", "src/app/(app)/reference/actions.ts", "tests/e2e/reference.spec.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "L"   # justified: два екрани (SCR-10 і SCR-11) із двадцятьма станами, що ділять одні й ті самі сценарії довідників; розділення дублювало б контекст
status: "done"
step: "COMMIT"
---

# T35 — Збудувати екрани довідників SCR-10 і запису довідника SCR-11

## Place in the sequence

- **Blocked by:** T14 — Реалізувати сценарії довідників складу: компоненти, магазини, пресети, поріг, T16 — Реалізувати читання замовлень, налаштування (коефіцієнт, ціна грама) і джерела замовлень, T25 — Створити компоненти відображення: StatusBadge, DataList, Card, StatCard, Money, Skeleton, EmptyState, ConfirmPanel, Tabs, T26 — Збудувати екран входу SCR-01, захист усіх сторінок і дій та /healthz · **Blocks:** T36 — Додати наскрізні тести на двох розмірах екрана й перевірку затримок на тестових обсягах · **Wave:** 7, стартує після завершення T14, T16, T25, T26 (найдовший ланцюг до цієї задачі).
- **Lane:** own lane (спільних файлів з іншими задачами немає).

## Why (user story)

> **As a** Користувач
> **I want** створювати, перейменовувати й архівувати компоненти, пресети, джерела замовлень і магазини закупівлі
> **So that** вибір у нових замовленнях і партіях лишається актуальним, а стара історія не ламається
>
> — `spec.md §4, US-14, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає екрани довідників: списки з вкладками й архівом, форму запису (для компонента — поріг, для пресета — склад) і пояснення блокувань.

## Inlined context

**SCR-10 — стани:**

> | State | Trigger / condition | Components | Source-ref |
> |---|---|---|---|
> | default | вкладки: компоненти, пресети, джерела замовлень, магазини; активні записи, архівні окремим перемикачем | AppShell, Tabs, DataList, StatusBadge, Button («Додати») | W-10 |
> | empty | у вкладці немає записів: «Додайте перший запис» | EmptyState, Button | W-10 |
> | archived | архівний запис із бейджем «архів», у нових замовленнях і партіях не пропонується (AC-63) | StatusBadge | W-10 |
> | blocked-archive | компонент із залишком чи в неархівованому пресеті: «спершу залишок має бути нульовим, а компонент прибраний з усіх пресетів» (AC-73) | Alert | W-10 |
> | blocked-delete | видалення використаного запису: «його можна лише архівувати» (AC-64) | Alert | W-10 |
> | confirm-delete | видалення невикористаного запису: підтвердження | ConfirmPanel | W-10 |
> | loading | N/A: короткі списки, окремий skeleton не потрібен | | |
> | error | збій читання чи запису | Alert | W-10 |
>
> — `screens.md §Screens, SCR-10, states, verbatim` · full text: [screens.md](../screens.md)

**SCR-11 — стани:**

> | State | Trigger / condition | Components | Source-ref |
> |---|---|---|---|
> | default (create) | назва; для компонента ще й поріг, для пресета ще й склад | FormField, TextField, NumberField, Button | W-11 |
> | default (edit) | перейменування: нова назва видна й у старих замовленнях і партіях (AC-74) | TextField | W-11 |
> | component | поле «Поріг закінчується» (ціле число ≥ 0, порожньо = без порога, AC-35) | NumberField | W-11 |
> | preset | список складу пресета: компонент і кількість, додати й прибрати рядок | SelectField, NumberField, DataList, Button | W-11 |
> | validation-name | назва порожня чи збігається з активним записом (AC-62) | FormField (error) | W-11 |
> | validation-threshold | поріг не ціле число ≥ 0 (AC-38) | FormField (error) | W-11 |
> | archive | кнопка «Архівувати» на екрані запису; блоки ті самі, що в SCR-10 (AC-63, AC-73) | Button, Alert | W-11 |
> | loading | збереження | Button (pending) | W-11 |
> | error | збій запису | Alert | W-11 |
> | empty | N/A: екран форми | | |
>
> — `screens.md §Screens, SCR-11, states, verbatim` · full text: [screens.md](../screens.md)

> ```text
> W-11
> +--------------------------------------------+
> | < Довідники    Компонент                   |
> | Назва   [Блок живлення]  (помилка під полем)|
> | Поріг "закінчується" [3]                   |
> | [Зберегти]                    [Архівувати] |
> +--------------------------------------------+
> ```
>
> — `screens.md §Screens, SCR-11, wireframe W-11, verbatim` · full text: [screens.md](../screens.md)

> ```text
>     User->>web: створює, перейменовує, архівує або видаляє запис
>     web->>inventory: змінити довідник
>     inventory->>db: читає запис і місця його використання
>     db-->>inventory: активні назви, залишок, пресети, історія використання
>     alt назва порожня або збігається з активним записом довідника
>         inventory-->>web: помилка, назва непорожня й унікальна
>         web-->>User: пояснення біля поля
>     else архівують компонент із ненульовим залишком чи у неархівованому пресеті
>         inventory-->>web: помилка, спершу залишок нуль і прибрати з усіх пресетів
>         web-->>User: пояснення, запис не змінено
>     else видаляють запис, що вже використаний
>         inventory-->>web: помилка, його можна лише архівувати
>         web-->>User: пояснення, запис не змінено
>     else архівують запис
>         inventory->>db: позначає запис архівним
>         Note over inventory,db: persists archived flag, history keeps the name
>         inventory-->>web: запис архівовано
>         web-->>User: у нових замовленнях і партіях запису немає
>     else перейменовують запис
>         inventory->>db: оновлює назву
>         Note over inventory,db: persists new name, shown everywhere including old records
>         inventory-->>web: назву виправлено
>     else створюють запис
>         inventory->>db: пише новий запис
>         Note over inventory,db: persists reference record
>         inventory-->>web: запис створено й доступний у виборі
>     end
>     Note over User,db: Постумова: стара історія не ламається
> ```
> ```
>
> — `sad.md §6 Runtime view, Flow 12, abridged` · full text: [sad.md](../sad.md)

**Рішення ADR (Server Actions і сесія в кожній дії):**

> **Chosen:** варіант 1. `target_surfaces: [web-frontend]`. Сторінки є серверними компонентами й читають дані через `app` шар модулів; інтерактивні частини (насамперед SCR-06) є клієнтськими компонентами, що викликають Server Actions. Server Actions є звичайними HTTP POST на сервер, тому **кожна дія сама перевіряє сесію (ADR-0003) і викликає `app` модуля, який валідує вхідні дані**, а не покладається на закритість сторінок. Публічного JSON-API немає; за потреби його можна додати пізніше як тонкі Route Handlers над тими самими use case-ами. Варіант 2 дає надто незручну форму комплектації на телефоні, варіант 3 збільшує поверхню атаки без заявлених клієнтів.
>
> — `ADR-0001 §Decision outcome, verbatim` · full text: [ADR-0001](../adr/0001-render-ui-on-the-server-with-client-islands-and-server-actions.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Server Actions у `reference/actions.ts` (кожна: `requireSession()` → `app`): `createRecordAction`, `renameRecordAction`, `archiveRecordAction`, `deleteRecordAction`, `setThresholdAction`; компоненти, пресети, магазини → `inventory.app` (T14), джерела замовлень → `orders.app` (T16). Помилки `validation.name`, `validation.threshold`, `catalog.archive_blocked`, `catalog.in_use`.

## Acceptance criteria

### AC-38 — error

> **Given** Користувач задає поріг для компонента
> **When** він вводить значення, що не є цілим числом не меншим за нуль
> **Then** система блокує збереження й пояснює, що поріг має бути цілим числом не меншим за нуль
>
> — `spec.md §5, AC-38, verbatim` · full text: [spec.md](../spec.md)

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

### AC-73 — error

> **Given** компонент, у якого на складі є залишок, або компонент, що входить у неархівований пресет
> **When** Користувач намагається архівувати цей компонент
> **Then** система блокує архівування й пояснює, що спершу залишок має бути нульовим, а компонент прибраний з усіх неархівованих пресетів
>
> — `spec.md §5, AC-73, verbatim` · full text: [spec.md](../spec.md)

### AC-74 — domain invariant

> **Given** компонент, пресет, джерело чи магазин уже використані в замовленнях або партіях
> **When** Користувач перейменовує цей запис
> **Then** нова назва показується скрізь, зокрема в старих замовленнях і партіях, бо перейменування є виправленням назви, а не новим записом
>
> — `spec.md §5, AC-74, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] SCR-10: вкладки (компоненти, пресети, джерела, магазини) через `Tabs`, перемикач «показати архівні», бейдж «архів» — `reference/page.tsx`.
- [ ] SCR-11: створення й редагування запису; для компонента поле «Поріг закінчується», для пресета список складу (компонент + кількість) — `reference/[kind]/**`.
- [ ] Стани: empty, archived, blocked-archive, blocked-delete, confirm-delete (`ConfirmPanel`), validation-name, validation-threshold — `reference/**`.
- [ ] e2e `reference.spec.ts`: AC-38, 62, 63, 64, 73, 74 — `tests/e2e/reference.spec.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| Архівування компонента із залишком | Alert «спершу залишок має бути нульовим, а компонент прибраний з усіх пресетів» (AC-73). |
| Видалення використаного запису | Alert «його можна лише архівувати» (AC-64). |
| Перейменування | Нова назва видна скрізь, зокрема в старих замовленнях і партіях (AC-74). |
| Поріг порожній | Допустимо: компонент без порога, до «закінчується» не потрапляє. |

## Definition of Done

- [ ] e2e `reference.spec.ts` проходить на двох розмірах.
- [ ] Кожна Server Action починається з `requireSession()`.
- [ ] `npm run build`, `npm run lint` чисті.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
