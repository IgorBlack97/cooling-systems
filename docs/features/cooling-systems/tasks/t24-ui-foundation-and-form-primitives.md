---
id: T24
title: "Підключити Tailwind CSS і створити оболонку AppShell та примітиви форм"
layer: "ui"
deps: []
blocks: ["T25", "T26"]
acs: []
files_hint: ["package.json", "postcss.config.mjs", "src/app/globals.css", "src/app/layout.tsx", "src/app/_lib/format.ts", "src/app/_components/ui/", "docs/design-system.md"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T24 — Підключити Tailwind CSS і створити оболонку AppShell та примітиви форм

## Place in the sequence

- **Blocked by:** — · **Blocks:** T25 — Створити компоненти відображення: StatusBadge, DataList, Card, StatCard, Money, Skeleton, EmptyState, ConfirmPanel, Tabs, T26 — Збудувати екран входу SCR-01, захист усіх сторінок і дій та /healthz · **Wave:** 1, перша хвиля: немає залежностей.
- **Lane:** ділить файли з T3 (`package.json`); T23 (`package.json`); T25 (`src/app/_components/ui/`); T30 (`src/app/_components/ui/`); T36 (`package.json`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> Власник і Батько в будь-який момент бачать залишки, скільки комплектів можна зібрати, на яку суму закуплено й продано та що закінчується.
>
> — `spec.md §2, Goal 2, verbatim` · full text: [spec.md](../spec.md)

Ця задача не має власної історії користувача: вона дає оболонку й примітиви, на яких побудовано всі екрани SCR-01…SCR-11 у двох розкладках.

## Inlined context

**Рішення ADR (стилі):**

> **Chosen:** варіант 1. Стилі задаються утилітними класами Tailwind CSS (мажорну версію закріплює `package-lock` під час `implement`), спільні значення (кольори, відступи, типографіка) лежать у токенах теми; компоненти власні й невеликі, реєструються в `docs/design-system.md` (розділ «Component inventory») під час `implement`. Адаптивність задається префіксами брейкпоінтів у розмітці. Вибір записано в `docs/design-system.md` розділ «Token source».
>
> — `ADR-0007 §Decision outcome, verbatim` · full text: [ADR-0007](../adr/0007-style-the-ui-with-tailwind-css-and-own-components.md)

**Наскрізні правила екранів (screens.md):**

> - **Posture:** responsive-both. Дві розкладки: `<768 px` (орієнтир 360 px) і `≥1 280 px`. Окремих мобільних сценаріїв немає (ux-flows, Platform decisions).
>
> …
>
> - **Меню (SCR-02…SCR-11):** `AppShell`. На 360 px нижня панель з чотирма розділами (Панель, Склад, Замовлення, Виплати) і кнопка «Ще» (Довідники, Налаштування, Вийти). На 1 280 px бічне меню зліва з усіма шістьма розділами й «Вийти». Однаково для Власника й Батька (AC-04).
>
> …
>
> - **Помилки валідації:** текст під полем (`FormField`) і підсумок `Alert` угорі форми, коли помилка не про одне поле (брак залишку, блок за станом). Текст береться з `AppError.message` українською.
>
> …
>
> - **Суми:** гривні з двома знаками («1 234,56 ₴»), зберігаються в копійках; компонент `Money`.
>
> — `screens.md §Global rules, abridged` · full text: [screens.md](../screens.md)

> Server Actions є звичайними HTTP POST на сервер
>
> — `ADR-0001 §Decision outcome, abridged` · full text: [ADR-0001](../adr/0001-render-ui-on-the-server-with-client-islands-and-server-actions.md)

**Hard rule (конвенції проєкту):**

> - [`CLAUDE.md`](../../../CLAUDE.md) і [`docs/architecture-map.md`](../../architecture-map.md): бізнес-правила лише в `domain`; гроші цілі копійки без чисел із плаваючою комою; єдиний тип помилки `AppError` із `code` і `message`; ідентифікатори генерує застосунок (UUIDv7), номер замовлення окреме поле; персистентність лише через `infra` модуля; міжмодульні виклики лише через публічний `app` іншого модуля, без подій; міграції зворотні або ідемпотентні.
>
> — `sad.md §2 Constraints, Conventions, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Компоненти — у `src/app/_components/ui/` (приватна папка App Router). `formatKop(kop: number): string` у `src/app/_lib/format.ts` — лише відображення «1 234,56 ₴», без бізнес-правил.

## Acceptance criteria

**Критерій приймання — компоненти з screens.md (AC зі spec §5 для цієї задачі немає):**

> | Component | Why no existing primitive fits | Registered in design-system |
> |---|---|---|
> | NEW: AppShell | жодної оболонки немає (`src/app/layout.tsx` порожній): нижня панель на 360 px, бічне меню на 1 280 px | pending |
> | NEW: Button | немає кнопки зі станами default / pending / disabled | pending |
> | NEW: TextField | немає поля тексту (логін, пароль, назва, ТТН, дата) | pending |
> | NEW: NumberField | немає цілочисельного поля (кількість, поріг, коефіцієнт, вага з точністю 0,1) | pending |
> | NEW: MoneyField | немає поля грошей: ввід у гривнях, значення в копійках, два знаки | pending |
> | NEW: SelectField | немає вибору зі списку (компонент, магазин, джерело, пресет) | pending |
> | NEW: Checkbox | немає чекбокса («без податку») | pending |
> | NEW: FormField | немає обгортки «підпис + поле + текст помилки під полем» | pending |
> | NEW: Alert | немає блоку повідомлення (error, info, success, warning) | pending |
>
> — `screens.md §New components, abridged` · full text: [screens.md](../screens.md)

**Критерій приймання — NFR зі spec §6 (AC зі spec §5 для цієї задачі немає):**

> | Aspect | Target | Measurement |
> |---|---|---|
> | Адаптивність | усі основні сценарії придатні на екрані шириною від 360 px і на 1 280 px | наскрізні тести на двох розмірах |
>
> — `spec.md §6, NFR table, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Додати Tailwind CSS і його PostCSS-плагін (мажорну версію закріпити в `package-lock.json`), створити `globals.css` із токенами теми — `package.json`, `postcss.config.mjs`, `src/app/globals.css`.
- [ ] Підключити `globals.css` у кореневому `layout.tsx` (мова `uk`, назва залишається) — `src/app/layout.tsx`.
- [ ] `AppShell`: нижня панель із чотирма розділами й кнопкою «Ще» (Довідники, Налаштування, Вийти) на `<768 px`; бічне меню з шістьма розділами й «Вийти» на `≥1 280 px`; однаково для обох акаунтів — `src/app/_components/ui/app-shell.tsx`.
- [ ] `Button` (default/pending/disabled), `TextField`, `NumberField`, `MoneyField` (введення в гривнях, значення передається рядком), `SelectField`, `Checkbox`, `FormField` (підпис, поле, текст помилки під полем), `Alert` (error/info/success/warning) — `src/app/_components/ui/*.tsx`.
- [ ] `formatKop` (розділювач тисяч і «₴», кома) — `src/app/_lib/format.ts` з юніт-тестом.
- [ ] Зареєструвати кожен компонент у `docs/design-system.md` (розділ Component inventory) із `file:line`, станами й нотатками; заповнити Token source значеннями з `globals.css` — `docs/design-system.md`.

## Edge cases

| Case | Behaviour |
|---|---|
| Екран 360 px і 1 280 px | Однакові дані й дії; змінюється лише розкладка (меню знизу/збоку). |
| Користувацький текст у підписах чи повідомленнях | Виводиться як текст React, без `dangerouslySetInnerHTML` (spec §6.1). |
| Поле в стані pending | Кнопка збереження вимкнена з підписом «Зберігаю…». |
| Нова залежність крім Tailwind | Не додавати; питання до Власника (ADR-0007: компоненти власні). |

## Definition of Done

- [ ] `npm run build` і `npm run lint` чисті.
- [ ] `formatKop` має юніт-тест (`1234.56 ₴` → «1 234,56 ₴»).
- [ ] `docs/design-system.md` містить дев'ять нових рядків інвентаря.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
