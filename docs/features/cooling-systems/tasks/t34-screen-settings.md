---
id: T34
title: "Збудувати екран налаштувань SCR-09: коефіцієнт податку й ціна грама"
layer: "ui"
deps: ["T16", "T25", "T26"]
blocks: []
acs: ["AC-47", "AC-48", "AC-76"]
files_hint: ["src/app/(app)/settings/page.tsx", "src/app/(app)/settings/actions.ts", "tests/e2e/settings.spec.ts"]
owner: "Igor Black"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T34 — Збудувати екран налаштувань SCR-09: коефіцієнт податку й ціна грама

## Place in the sequence

- **Blocked by:** T16 — Реалізувати читання замовлень, налаштування (коефіцієнт, ціна грама) і джерела замовлень, T25 — Створити компоненти відображення: StatusBadge, DataList, Card, StatCard, Money, Skeleton, EmptyState, ConfirmPanel, Tabs, T26 — Збудувати екран входу SCR-01, захист усіх сторінок і дій та /healthz · **Blocks:** — · **Wave:** 7, стартує після завершення T16, T25, T26 (найдовший ланцюг до цієї задачі).
- **Lane:** own lane (спільних файлів з іншими задачами немає).

## Why (user story)

> **As a** Власник
> **I want** змінювати коефіцієнт податку й ціну грама друку в налаштуваннях
> **So that** нові замовлення враховують актуальні значення, а вже створені не змінюються
>
> — `spec.md §4, US-12, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає екран двох глобальних налаштувань, зміна яких діє лише на нові замовлення.

## Inlined context

**SCR-09 — стани:**

> | State | Trigger / condition | Components | Source-ref |
> |---|---|---|---|
> | default | поточні коефіцієнт податку й ціна грама, підказка «діє лише на нові замовлення» (AC-47, AC-49) | AppShell, FormField, NumberField, MoneyField, Button | W-09 |
> | loading | збереження | Button (pending) | W-09 |
> | validation-coefficient | не більший за 0, більший за 1 або понад два знаки (AC-48) | FormField (error) | W-09 |
> | validation-price | не число, від'ємна або понад два знаки (AC-76) | FormField (error) | W-09 |
> | success | «Збережено, діє для нових замовлень» | Alert (success) | W-09 |
> | error | збій запису | Alert | W-09 |
> | empty | N/A: значення завжди існують (стартові з міграції 03) | | |
>
> — `screens.md §Screens, SCR-09, states, verbatim` · full text: [screens.md](../screens.md)

> ```text
> W-09
> +--------------------------------------------+
> | Налаштування                               |
> | Коефіцієнт податку [0,93]                  |
> | Ціна грама друку   [0,60] ₴                |
> | Діє лише на нові замовлення  [Зберегти]    |
> +--------------------------------------------+
> ```
>
> — `screens.md §Screens, SCR-09, wireframe W-09, verbatim` · full text: [screens.md](../screens.md)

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

**Рішення ADR (Server Actions і сесія в кожній дії):**

> **Chosen:** варіант 1. `target_surfaces: [web-frontend]`. Сторінки є серверними компонентами й читають дані через `app` шар модулів; інтерактивні частини (насамперед SCR-06) є клієнтськими компонентами, що викликають Server Actions. Server Actions є звичайними HTTP POST на сервер, тому **кожна дія сама перевіряє сесію (ADR-0003) і викликає `app` модуля, який валідує вхідні дані**, а не покладається на закритість сторінок. Публічного JSON-API немає; за потреби його можна додати пізніше як тонкі Route Handlers над тими самими use case-ами. Варіант 2 дає надто незручну форму комплектації на телефоні, варіант 3 збільшує поверхню атаки без заявлених клієнтів.
>
> — `ADR-0001 §Decision outcome, verbatim` · full text: [ADR-0001](../adr/0001-render-ui-on-the-server-with-client-islands-and-server-actions.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Сторінка викликає `orders.getSettings()`; Server Action `saveSettingsAction({ taxCoeff, pricePerGram })` у `settings/actions.ts` (`requireSession()` → `orders.saveSettings`). Помилки `validation.tax_coeff`, `validation.price_per_gram` показуються біля поля. Зміну пароля цей екран не містить (screens.md); її лишає CLI з T12.

## Acceptance criteria

### AC-47 — happy path

> **Given** коефіцієнт податку 0,93 і існують замовлення, створені з ним
> **When** Власник змінює коефіцієнт на 0,92
> **Then** нові замовлення рахуються за 0,92, а раніше створені лишаються з 0,93
>
> — `spec.md §5, AC-47, verbatim` · full text: [spec.md](../spec.md)

### AC-48 — error

> **Given** Власник змінює коефіцієнт податку
> **When** він вводить значення, що не більше нуля, більше одиниці або має більше двох знаків після коми
> **Then** система блокує збереження й пояснює, що коефіцієнт має бути більшим за нуль, не більшим за одиницю й мати не більше двох знаків після коми
>
> — `spec.md §5, AC-48, verbatim` · full text: [spec.md](../spec.md)

### AC-76 — error

> **Given** Власник змінює ціну грама друку
> **When** він вводить значення, що не є числом, менше за нуль або має більше двох знаків після коми
> **Then** система блокує збереження й пояснює, що ціна грама має бути числом не меншим за нуль із точністю до копійки
>
> — `spec.md §5, AC-76, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Сторінка налаштувань: поля коефіцієнта (кома, два знаки) і ціни грама, підказка «Діє лише на нові замовлення» — `settings/page.tsx`.
- [ ] Server Action збереження; стани loading, validation-coefficient, validation-price, success, error — `settings/actions.ts`.
- [ ] e2e `settings.spec.ts`: AC-47 (0,93 → 0,92; нове замовлення з 0,92, старе з 0,93), AC-48, AC-76 — `tests/e2e/settings.spec.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| Коефіцієнт `0` чи `1,01` чи `0,925` | Помилка біля поля з поясненням правила (AC-48). |
| Ціна грама `-1` чи `abc` чи `0,555` | Помилка «число не менше нуля з точністю до копійки» (AC-76). |
| Успішне збереження | «Збережено, діє для нових замовлень»; раніше створені замовлення не змінюються. |

## Definition of Done

- [ ] e2e `settings.spec.ts` проходить на двох розмірах.
- [ ] Кожна Server Action починається з `requireSession()`.
- [ ] `npm run build`, `npm run lint` чисті.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
