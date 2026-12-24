---
id: T2
title: "Привести CLAUDE.md і карту архітектури до рішень design"
layer: "docs"
deps: []
blocks: []
acs: []
files_hint: ["CLAUDE.md", "docs/architecture-map.md", "src/modules/returns/"]
owner: "Igor Black"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T2 — Привести CLAUDE.md і карту архітектури до рішень design

## Place in the sequence

- **Blocked by:** — · **Blocks:** — · **Wave:** 1, перша хвиля: немає залежностей.
- **Lane:** own lane (спільних файлів з іншими задачами немає).

## Why (user story)

> Чистий прибуток замовлення, виплата татові та статуси оплати й виплат рахуються й зберігаються системою за узгодженими правилами, без кольорів клітинок.
>
> — `spec.md §2, Goal 3, verbatim` · full text: [spec.md](../spec.md)

Ця задача не змінює поведінку, а прибирає застарілі твердження в документах, за якими працюватимуть наступні задачі, щоб вони не будували вилучений модуль `returns`.

## Inlined context

**Джерело задачі (sad §11):**

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | Карта каркасу (`docs/architecture-map.md`) і `CLAUDE.md` застаріли: модуль `returns`, контейнер резервної копії, розрахунок виплати (карта кладе його в `payouts`, а за ADR-0009 рахує `orders`), а `CLAUDE.md` ще каже «стилі не обрано» (ADR-0007) | Low | оновити обидва файли й прибрати порожні папки `src/modules/returns` (ADR-0009); due: before `/sdd:tasks` | Igor |
>
> — `sad.md §11 Risks and technical debt, abridged` · full text: [sad.md](../sad.md)

**Рішення про модулі (ADR-0009):**

> **Chosen:** варіант 1.
>
> | Модуль | Шари | Відповідальність |
> |---|---|---|
> | `auth` | app, infra | акаунти, сесії, блокування входу (за ADR-0003) |
> | `inventory` | domain, app, infra | компоненти, магазини, партії, розподіли, FIFO, залишки, пороги, пресети |
> | `orders` | domain, app, infra | замовлення, джерела, налаштування (коефіцієнт, ціна грама), статуси, скасування, збиток, знімки грошей |
> | `payouts` | domain, app, infra | виплата `due`/`given`, баланс Батька |
> | `dashboard` | domain, app | лише читає: залишки, закуплено й продано, комплекти за пресетами, «закінчується» |
> | `import` | domain, app, infra | разове перенесення з Excel |
>
> Залежності йдуть в один бік: `orders` → `inventory`, `payouts`; `dashboard` → `inventory`, `orders`; `import` → `inventory`, `orders`, `payouts`; `payouts` і `inventory` не залежать від `orders`. Модуль `returns` прибирається: оновити `CLAUDE.md`, `docs/architecture-map.md` і видалити порожні папки `src/modules/returns` має Власник або окремий крок (цей документ їх не змінює).
>
> — `ADR-0009 §Decision outcome, verbatim` · full text: [ADR-0009](../adr/0009-split-modules-into-inventory-orders-payouts-dashboard-import-and-auth.md)

**Рішення про стилі (ADR-0007):**

> **Chosen:** варіант 1. Стилі задаються утилітними класами Tailwind CSS (мажорну версію закріплює `package-lock` під час `implement`), спільні значення (кольори, відступи, типографіка) лежать у токенах теми; компоненти власні й невеликі, реєструються в `docs/design-system.md` (розділ «Component inventory») під час `implement`. Адаптивність задається префіксами брейкпоінтів у розмітці. Вибір записано в `docs/design-system.md` розділ «Token source».
>
> — `ADR-0007 §Decision outcome, verbatim` · full text: [ADR-0007](../adr/0007-style-the-ui-with-tailwind-css-and-own-components.md)

**Hard rule (конвенції проєкту):**

> - [`CLAUDE.md`](../../../CLAUDE.md) і [`docs/architecture-map.md`](../../architecture-map.md): бізнес-правила лише в `domain`; гроші цілі копійки без чисел із плаваючою комою; єдиний тип помилки `AppError` із `code` і `message`; ідентифікатори генерує застосунок (UUIDv7), номер замовлення окреме поле; персистентність лише через `infra` модуля; міжмодульні виклики лише через публічний `app` іншого модуля, без подій; міграції зворотні або ідемпотентні.
>
> — `sad.md §2 Constraints, Conventions, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

## Acceptance criteria

**Критерій приймання — ризик із sad §11 (AC зі spec §5 для цієї задачі немає):**

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | Карта каркасу (`docs/architecture-map.md`) і `CLAUDE.md` застаріли: модуль `returns`, контейнер резервної копії, розрахунок виплати (карта кладе його в `payouts`, а за ADR-0009 рахує `orders`), а `CLAUDE.md` ще каже «стилі не обрано» (ADR-0007) | Low | оновити обидва файли й прибрати порожні папки `src/modules/returns` (ADR-0009); due: before `/sdd:tasks` | Igor |
>
> — `sad.md §11 Risks and technical debt, abridged` · full text: [sad.md](../sad.md)

## Checklist

- [ ] У `CLAUDE.md` замінити список модулів на `inventory, orders, payouts, dashboard, import, auth`; прибрати `returns`; для `auth` лишити «без `domain`» — `CLAUDE.md`.
- [ ] У `CLAUDE.md` замінити рядок «UI library and styling are not chosen yet…» на посилання на ADR-0007 (Tailwind CSS і власні компоненти) — `CLAUDE.md`.
- [ ] У `docs/architecture-map.md` прибрати модуль `returns` і контейнер/ребро «Off-host backup» (резервна копія відкладена, spec §3), розрахунок виплати віднести до `orders` — `docs/architecture-map.md`.
- [ ] Видалити порожні каталоги й `.gitkeep` у `src/modules/returns/` (лише ці файли) — `src/modules/returns/`.
- [ ] Додати `dashboard` до `src/modules/` лише з каталогами `domain` і `app` (як у ADR-0009) — `src/modules/dashboard/`.

## Edge cases

| Case | Behaviour |
|---|---|
| У `src/modules/returns/` з'явився код | Не видаляти: зупинитись і спитати Власника (очікується лише `.gitkeep`). |
| `docs/design-system.md` теж містить «none yet» | Не чіпати: його оновлює `implement` разом із першим екраном (screens.md §New components). |

## Definition of Done

- [ ] `grep -ri "returns\|off-host backup" CLAUDE.md docs/architecture-map.md` не знаходить застарілих згадок.
- [ ] `npm run build` і `npm test` не зламані видаленням папки.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
- [ ] `npm run lint` і `npx tsc --noEmit` чисті
