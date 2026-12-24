---
status: Living
tool: code
figma_file: ""
pen_file: ""
updated_at: "2026-12-23"
---

# Design system — cooling-systems

> Дизайн-канон проєкту, створений один раз `design-system` і той, що читають `ux-flows`,
> `screens`, `implement`, `review`. Закомічений: вибір інструмента й інвентар спільні для команди.
> `docs/architecture-map.md` §Frontend / UI foundation лишається інвентарем **коду**; цей файл —
> дизайн-канон (інструмент, платформа, токени, компоненти, наскрізні правила). Оновлюється через
> `/sdd:design-system`, коли змінюється основа.

## Platform posture

- **Posture:** responsive-both — двоє користувачів, обоє працюють і з телефона, і з комп'ютера.
- **Breakpoints / device classes:** - (ще не зафіксовані; визначаються разом із першим екраном)

## Design tool

- **Tool:** code — у сесії немає Figma/Pencil MCP; екрани малюються markdown-каркасами в `screens.md`.
- **Library location:** компоненти в репозиторії і є бібліотекою (`src/app`, коли з'являться).

## Token source

- **Styling approach:** Tailwind CSS + власні компоненти (рішення design 2026-12-24, [ADR-0007](features/cooling-systems/adr/0007-style-the-ui-with-tailwind-css-and-own-components.md)); значення токенів з'являться з першим екраном.
- **Colors:** none yet — з'являться з першим екраном (очікувано `src/app/globals.css`).
- **Spacing / sizing:** none yet — там само.
- **Typography:** none yet — там само.

Бібліотека компонентів і підхід до стилів ще не обрані (`docs/architecture-map.md` §Frontend). Перший UI-екран фіксує вибір і заповнює цей розділ.

## Component inventory

UI-коду ще немає (`src/app/layout.tsx:1` і `src/app/page.tsx:1` — лише порожня оболонка), тож примітивів немає. `screens.md` оголошує потрібні компоненти як `NEW: Name` із поясненням, а `implement` реєструє їх тут із цитатою `file:line`.

| Component | Source (`file:line` / node / URL) | States it supports | Notes |
|---|---|---|---|
| (порожньо) | `src/app/page.tsx:1` | - | оболонка без примітивів |

## Interaction & writing conventions

- **Errors:** не вирішено — фіксується першим екраном із формою; помилки йдуть через `AppError` (`src/shared/errors.ts:1`) з `code` і `message`.
- **Empty states:** не вирішено — фіксується першим екраном зі списком.
- **Loading:** не вирішено — фіксується першим екраном із даними.
- **Validation:** не вирішено — фіксується першим екраном із формою.
- **Microcopy tone:** українська мова інтерфейсу, коротко й по справі; суми в гривнях, зберігаються в копійках.
