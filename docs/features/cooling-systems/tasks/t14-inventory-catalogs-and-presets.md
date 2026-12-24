---
id: T14
title: "Реалізувати сценарії довідників складу: компоненти, магазини, пресети, поріг"
layer: "app"
deps: ["T1", "T5", "T8"]
blocks: ["T21", "T30", "T35"]
acs: ["AC-38", "AC-62", "AC-63", "AC-64", "AC-73", "AC-74"]
files_hint: ["src/modules/inventory/app/catalog.ts", "src/modules/inventory/app/presets.ts", "src/modules/inventory/app/index.ts", "src/modules/inventory/infra/components-repo.ts", "src/modules/inventory/infra/stores-repo.ts", "src/modules/inventory/infra/presets-repo.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "L"   # justified: шість AC довідників плюс діаграма потоку 12 із шістьма гілками (створити, перейменувати, архівувати, видалити, блокування); гілки і є специфікацією сценарію
status: "done"
step: "COMMIT"
---

# T14 — Реалізувати сценарії довідників складу: компоненти, магазини, пресети, поріг

## Place in the sequence

- **Blocked by:** T1 — Налаштувати спільну основу БД: FK, UnitOfWork, UUIDv7, цілочисельне округлення, T5 — Перенести міграції 02 (склад) і 03 (замовлення) у живий каталог і описати схему Drizzle, T8 — Реалізувати в domain складу правила довідників: назви, архівування, поріг · **Blocks:** T21 — Реалізувати панель керування: комплекти за пресетами, закінчується, закуплено й продано, T30 — Збудувати форму замовлення SCR-06 із BatchPicker і живим розрахунком, T35 — Збудувати екрани довідників SCR-10 і запису довідника SCR-11 · **Wave:** 4, стартує після завершення T1, T5, T8 (найдовший ланцюг до цієї задачі).
- **Lane:** ділить файли з T13 (`src/modules/inventory/app/index.ts`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> **As a** Користувач
> **I want** створювати, перейменовувати й архівувати компоненти, пресети, джерела замовлень і магазини закупівлі
> **So that** вибір у нових замовленнях і партіях лишається актуальним, а стара історія не ламається
>
> — `spec.md §4, US-14, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає сценарії довідників модуля `inventory`: створити, перейменувати, архівувати чи видалити запис, задати поріг і прочитати склад пресета.

## Inlined context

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

> ```text
>     User->>web: задає поріг залишку компонента
>     web->>inventory: зберегти поріг
>     alt значення не ціле число не менше нуля
>         inventory-->>web: помилка, поріг має бути цілим числом не менше нуля
>         web-->>User: пояснення біля поля
>     else значення правильне
>         inventory->>db: пише поріг компонента
>         Note over inventory,db: persists component low stock threshold
>         inventory-->>web: поріг збережено
>     end
>     Note over User,db: Постумова: панель лише читає дані, скасоване замовлення в сумі продано не враховано
> ```
>
> — `sad.md §6 Runtime view, Flow 10, поріг, abridged` · full text: [sad.md](../sad.md)

**Hard rule (конвенції проєкту):**

> - [`CLAUDE.md`](../../../CLAUDE.md) і [`docs/architecture-map.md`](../../architecture-map.md): бізнес-правила лише в `domain`; гроші цілі копійки без чисел із плаваючою комою; єдиний тип помилки `AppError` із `code` і `message`; ідентифікатори генерує застосунок (UUIDv7), номер замовлення окреме поле; персистентність лише через `infra` модуля; міжмодульні виклики лише через публічний `app` іншого модуля, без подій; міграції зворотні або ідемпотентні.
>
> — `sad.md §2 Constraints, Conventions, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

Читає й пише (таблиці створені в T5; лише читання схеми):

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `name` | TEXT | NOT NULL | унікальна серед активних, див. частковий індекс |
> | `low_stock_threshold` | INTEGER | NULL, CHECK `>= 0` | поріг «закінчується» (AC-35, AC-38); NULL — порога немає, до списку не потрапляє |
> | `archived_at` | TEXT | NULL | AC-63, AC-74 |
>
> — `data-model.md §Entities, components, abridged` · full text: [data-model.md](../data-model.md)

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `id` | TEXT | PK, UUIDv7 | |
> | `preset_id` | TEXT | NOT NULL, FK → `presets(id)` ON DELETE CASCADE | |
> | `component_id` | TEXT | NOT NULL, FK → `components(id)` | |
> | `quantity` | INTEGER | NOT NULL, CHECK `> 0` | |
> | | | UNIQUE (`preset_id`, `component_id`) | один компонент один раз у пресеті |
>
> — `data-model.md §Entities, preset_items, abridged` · full text: [data-model.md](../data-model.md)

> `presets`: `id` TEXT PK, `name` TEXT NOT NULL (унікальна серед активних), `archived_at` TEXT NULL, `created_at`, `updated_at` TEXT NOT NULL.
>
> — `data-model.md §Entities, presets, verbatim` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Публічний `app` модуля `inventory` (доповнює T13; для сторінок і `dashboard`):

- `createComponent`, `renameComponent`, `archiveComponent`, `deleteComponent`, `setThreshold(componentId, raw)`; ті самі для `stores`; для пресетів: `createPreset({ name, items })`, `updatePreset`, `archivePreset`, `deletePreset`.
- Читання: `listComponents({ includeArchived })`, `listStores`, `listPresets`, `getPresetComposition(id)` (склад пресета для форми замовлення й панелі).
- Коди `AppError`: `validation.name`, `validation.threshold`, `catalog.archive_blocked`, `catalog.in_use`.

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

- [ ] Репозиторії `components`, `stores`, `presets`+`preset_items` (унікальність активних назв забезпечує частковий індекс; сценарій перевіряє її першим, щоб дати зрозуміле повідомлення) — `src/modules/inventory/infra/*.ts`.
- [ ] Сценарії довідників через правила T8 (AC-62, 63, 64, 73, 74) — `catalog.ts`.
- [ ] `setThreshold` (AC-38) — `catalog.ts`.
- [ ] Сценарії пресетів: склад — набір «компонент + кількість > 0», кожен компонент один раз; зміна пресета не торкається вже створених замовлень (вони копіюють склад, T17) — `presets.ts`.
- [ ] Інтеграційні тести AC-38, 62, 63, 64, 73, 74 — `tests/inventory-catalogs.test.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| Перейменування використаного запису | Нова назва скрізь, зокрема в старих партіях і замовленнях (AC-74): назва живе лише в таблиці довідника. |
| Архівування компонента з залишком чи в неархівованому пресеті | `catalog.archive_blocked` (AC-73). |
| Видалення використаного запису | `catalog.in_use`: лише архівувати (AC-64); невикористаний видаляється. |
| Пресет містить архівований компонент | Збереження пресета блокується, поки компонент не замінено. |
| Видалення пресета, що вже використаний | Замовлення не посилаються на пресет, тому видалення дозволене; пресет без історії видаляється фізично. |

## Definition of Done

- [ ] `tests/inventory-catalogs.test.ts` проходить.
- [ ] `inventory` не імпортує інші модулі.
- [ ] `npm run lint` чисто.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
