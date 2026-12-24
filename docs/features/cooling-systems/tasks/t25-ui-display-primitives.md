---
id: T25
title: "Створити компоненти відображення: StatusBadge, DataList, Card, StatCard, Money, Skeleton, EmptyState, ConfirmPanel, Tabs"
layer: "ui"
deps: ["T24"]
blocks: ["T27", "T28", "T29", "T30", "T31", "T33", "T34", "T35"]
acs: []
files_hint: ["src/app/_components/ui/", "docs/design-system.md"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T25 — Створити компоненти відображення: StatusBadge, DataList, Card, StatCard, Money, Skeleton, EmptyState, ConfirmPanel, Tabs

## Place in the sequence

- **Blocked by:** T24 — Підключити Tailwind CSS і створити оболонку AppShell та примітиви форм · **Blocks:** T27 — Збудувати панель керування SCR-02, T28 — Збудувати екрани складу SCR-03 і партії SCR-04, T29 — Збудувати список замовлень SCR-05 з пошуком за ТТН, T30 — Збудувати форму замовлення SCR-06 із BatchPicker і живим розрахунком, T31 — Збудувати картку замовлення SCR-07: статуси оплати й доставки, перенесені, скасовані, збиток, T33 — Збудувати екран виплат SCR-08: баланс Батька, віддано/не віддано, очікувані, коригування, борг, T34 — Збудувати екран налаштувань SCR-09: коефіцієнт податку й ціна грама, T35 — Збудувати екрани довідників SCR-10 і запису довідника SCR-11 · **Wave:** 2, стартує після завершення T24 (найдовший ланцюг до цієї задачі).
- **Lane:** ділить файли з T24 (`src/app/_components/ui/`); T30 (`src/app/_components/ui/`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> Власник і Батько в будь-який момент бачать залишки, скільки комплектів можна зібрати, на яку суму закуплено й продано та що закінчується.
>
> — `spec.md §2, Goal 2, verbatim` · full text: [spec.md](../spec.md)

Ця задача не має власної історії користувача: вона дає компоненти показу статусів, списків, сум, порожніх і завантажувальних станів, на яких стоять екрани.

## Inlined context

**Рішення ADR (стилі):**

> **Chosen:** варіант 1. Стилі задаються утилітними класами Tailwind CSS (мажорну версію закріплює `package-lock` під час `implement`), спільні значення (кольори, відступи, типографіка) лежать у токенах теми; компоненти власні й невеликі, реєструються в `docs/design-system.md` (розділ «Component inventory») під час `implement`. Адаптивність задається префіксами брейкпоінтів у розмітці. Вибір записано в `docs/design-system.md` розділ «Token source».
>
> — `ADR-0007 §Decision outcome, verbatim` · full text: [ADR-0007](../adr/0007-style-the-ui-with-tailwind-css-and-own-components.md)

**Наскрізні правила екранів (screens.md):**

> - **Loading:** `Skeleton` для SCR-02, 03, 05, 08 (читання даних); у формах кнопка збереження стає pending з підписом «Зберігаю…» і вимкнена. Інші екрани без окремого loading.
>
> …
>
> - **Error (read):** збій читання даних показує `Alert` «Не вдалося завантажити дані» й кнопку «Спробувати ще» (єдиний тип помилки `AppError`, sad §8).
>
> …
>
> - **Суми:** гривні з двома знаками («1 234,56 ₴»), зберігаються в копійках; компонент `Money`.
>
> — `screens.md §Global rules, abridged` · full text: [screens.md](../screens.md)

**Поведінка, яку мають компоненти:**

> | Component | Why no existing primitive fits | Registered in design-system |
> |---|---|---|
> | NEW: StatusBadge | немає бейджа статусів оплати, доставки, виплати, «скасовано», «архів», «вичерпана» | pending |
> | NEW: DataList | немає списку: таблиця на 1 280 px і картки на 360 px (орієнтир: однакові дані, різна розкладка) | pending |
> | NEW: ConfirmPanel | немає панелі підтвердження на місці (діалогів немає за ux-flows: підтвердження — крок на екрані) | pending |
>
> — `screens.md §New components, abridged` · full text: [screens.md](../screens.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

## Acceptance criteria

**Критерій приймання — компоненти з screens.md (AC зі spec §5 для цієї задачі немає):**

> | Component | Why no existing primitive fits | Registered in design-system |
> |---|---|---|
> | NEW: MoneyField | немає поля грошей: ввід у гривнях, значення в копійках, два знаки | pending |
> | NEW: StatusBadge | немає бейджа статусів оплати, доставки, виплати, «скасовано», «архів», «вичерпана» | pending |
> | NEW: DataList | немає списку: таблиця на 1 280 px і картки на 360 px (орієнтир: однакові дані, різна розкладка) | pending |
> | NEW: Card | немає контейнера секції | pending |
> | NEW: StatCard | немає плитки числа (закуплено, продано, баланс) | pending |
> | NEW: Money | немає відображення суми з копійок у гривнях (формат «1 234,56 ₴») | pending |
> | NEW: Skeleton | немає заглушки завантаження | pending |
> | NEW: EmptyState | немає блоку порожнього списку з підказкою дії | pending |
> | NEW: ConfirmPanel | немає панелі підтвердження на місці (діалогів немає за ux-flows: підтвердження — крок на екрані) | pending |
> | NEW: Tabs | немає перемикача вкладок довідників | pending |
>
> — `screens.md §New components, abridged` · full text: [screens.md](../screens.md)

## Checklist

- [ ] `StatusBadge` (оплата, доставка, виплата, «скасовано», «архів», «вичерпана»), `Card`, `StatCard`, `Money` (через `formatKop`) — `src/app/_components/ui/*.tsx`.
- [ ] `DataList`: таблиця на `≥1 280 px`, картки на `<768 px`, ті самі дані — `src/app/_components/ui/data-list.tsx`.
- [ ] `Skeleton`, `EmptyState` (напис + дія), `Tabs`, `ConfirmPanel` (панель підтвердження на місці екрана, не модальний діалог) — `src/app/_components/ui/*.tsx`.
- [ ] Зареєструвати компоненти в `docs/design-system.md` із `file:line` — `docs/design-system.md`.

## Edge cases

| Case | Behaviour |
|---|---|
| Порожній список у `DataList` | Показує `EmptyState`, а не порожню таблицю. |
| Дуже довга назва компонента чи ім'я клієнта | Переноситься/обрізається без горизонтальної прокрутки сторінки на 360 px. |
| Колір як єдина ознака статусу | Бейдж завжди має текст («оплачено», «скасовано»). |
| `ConfirmPanel` без підтвердження | Дія не виконується; панель закривається без наслідків. |

## Definition of Done

- [ ] `npm run build` і `npm run lint` чисті.
- [ ] Компоненти зареєстровані в `docs/design-system.md`.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
