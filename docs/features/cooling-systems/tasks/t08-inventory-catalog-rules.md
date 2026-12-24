---
id: T8
title: "Реалізувати в domain складу правила довідників: назви, архівування, поріг"
layer: "domain"
deps: []
blocks: ["T14"]
acs: ["AC-38", "AC-63", "AC-64", "AC-73", "AC-74"]
files_hint: ["src/modules/inventory/domain/catalog.ts", "src/modules/inventory/domain/catalog.test.ts"]
owner: "Igor Black"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T8 — Реалізувати в domain складу правила довідників: назви, архівування, поріг

## Place in the sequence

- **Blocked by:** — · **Blocks:** T14 — Реалізувати сценарії довідників складу: компоненти, магазини, пресети, поріг · **Wave:** 1, перша хвиля: немає залежностей.
- **Lane:** own lane (спільних файлів з іншими задачами немає).

## Why (user story)

> **As a** Користувач
> **I want** створювати, перейменовувати й архівувати компоненти, пресети, джерела замовлень і магазини закупівлі
> **So that** вибір у нових замовленнях і партіях лишається актуальним, а стара історія не ламається
>
> — `spec.md §4, US-14, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає чисті правила довідників: непорожня унікальна назва, архівування замість видалення, заборона архівувати компонент із залишком і поріг «закінчується».

## Inlined context

> ```text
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
> — `sad.md §6 Runtime view, Flow 12, alt-гілки, abridged` · full text: [sad.md](../sad.md)

> | `low_stock_threshold` | INTEGER | NULL, CHECK `>= 0` | поріг «закінчується» (AC-35, AC-38); NULL — порога немає, до списку не потрапляє |
>
> …
>
> | `archived_at` | TEXT | NULL | AC-63, AC-74 |
>
> — `data-model.md §Entities, components, abridged` · full text: [data-model.md](../data-model.md)

**Відомий нюанс:**

> - **TBD-6:** регістр назв довідників (`Кулер` / `кулер`): частковий унікальний індекс порівнює точно; нормалізацію (trim) робить `app`, ігнорування регістра для кирилиці SQLite `NOCASE` не вміє.
>
> — `data-model.md §Findings, TBD-6, verbatim` · full text: [data-model.md](../data-model.md)

**Hard rule (конвенції проєкту):**

> - [`CLAUDE.md`](../../../CLAUDE.md) і [`docs/architecture-map.md`](../../architecture-map.md): бізнес-правила лише в `domain`; гроші цілі копійки без чисел із плаваючою комою; єдиний тип помилки `AppError` із `code` і `message`; ідентифікатори генерує застосунок (UUIDv7), номер замовлення окреме поле; персистентність лише через `infra` модуля; міжмодульні виклики лише через публічний `app` іншого модуля, без подій; міграції зворотні або ідемпотентні.
>
> — `sad.md §2 Constraints, Conventions, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Публічні функції `domain`: `normalizeName(raw)` (trim), `validateName(name, activeNames, selfId?)` → `validation.name`; `validateThreshold(raw)` → `validation.threshold`; `canArchiveComponent({ remaining, inActivePresets })` → `catalog.archive_blocked`; `canDelete({ usedCount })` → `catalog.in_use`.

## Acceptance criteria

### AC-38 — error

> **Given** Користувач задає поріг для компонента
> **When** він вводить значення, що не є цілим числом не меншим за нуль
> **Then** система блокує збереження й пояснює, що поріг має бути цілим числом не меншим за нуль
>
> — `spec.md §5, AC-38, verbatim` · full text: [spec.md](../spec.md)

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

- [ ] `normalizeName` і `validateName`: порожня або збігається з іншим активним записом того ж довідника → помилка (AC-63) — `catalog.ts`.
- [ ] `validateThreshold`: ціле число ≥ 0, порожньо = без порога (AC-38) — `catalog.ts`.
- [ ] `canArchiveComponent`: блок, якщо залишок > 0 або компонент у неархівованому пресеті (AC-73) — `catalog.ts`.
- [ ] `canDelete`: використаний запис можна лише архівувати (AC-64); перейменування завжди дозволене й змінює назву скрізь (AC-74) — `catalog.ts`.
- [ ] Юніт-тести на кожен AC — `catalog.test.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| Назва збігається з АРХІВНИМ записом | Дозволено (унікальність лише серед активних). |
| Назва з пробілами по краях | Нормалізується trim, порівняння точне (регістр кирилиці не ігнорується, TBD-6). |
| Поріг `0` | Дозволено: компонент потрапляє до «закінчується», коли залишок ≤ 0. |
| Поріг `-1` або `2,5` або `abc` | `validation.threshold` з поясненням «ціле число не менше нуля». |

## Definition of Done

- [ ] Юніт-тести `catalog.test.ts` проходять без бази.
- [ ] `domain` не має імпортів з `app`/`infra`.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
- [ ] `npm run lint` і `npx tsc --noEmit` чисті
