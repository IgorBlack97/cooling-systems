---
status: Accepted
owner: "Igor Black"
reviewers: ["Tech Lead"]
updated_at: "2026-12-24"
feature_size: "XL"
ticket: "n/a"
---

# 0007 — Style the UI with Tailwind CSS and own components

- **Status:** Accepted
- **Date:** 2026-12-24
- **Deciders:** Igor Black (owner), design session

## Context

У проєкті ще немає бібліотеки компонентів і підходу до стилів: `docs/design-system.md` фіксує лише posture «responsive-both» і tool «code», а вибір стилів залишав першому UI-екрану. Вибір стилів торкається кожного екрана (SCR-01…SCR-11), тож є архітектурним. Усі основні сценарії мають працювати від 360 px до 1 280 px (spec §6 NFR «Адаптивність»).

## Decision drivers

- spec §6 NFR «Адаптивність»: 360 px і 1 280 px.
- Ціль якості 3 (SAD §1): один оператор, мінімум зусиль на підтримку.
- Узгодженість з ADR-0001: серверні компоненти й клієнтські острівці.
- Правило «компоненти складаються з наявного, нові лише за потреби» (`docs/design-system.md`).

## Considered options

1. **Tailwind CSS + власні компоненти** — утилітні класи в розмітці й мала власна бібліотека компонентів (кнопка, поле, таблиця).
2. **Звичайний CSS (CSS Modules) без бібліотеки** — окремий файл стилів на компонент, спільні значення в CSS-змінних `src/app/globals.css`.
3. **Відкласти вибір до етапу `screens`** — рекомендація design; Власник вирішив зафіксувати зараз.

## Decision outcome

**Chosen:** варіант 1. Стилі задаються утилітними класами Tailwind CSS (мажорну версію закріплює `package-lock` під час `implement`), спільні значення (кольори, відступи, типографіка) лежать у токенах теми; компоненти власні й невеликі, реєструються в `docs/design-system.md` (розділ «Component inventory») під час `implement`. Адаптивність задається префіксами брейкпоінтів у розмітці. Вибір записано в `docs/design-system.md` розділ «Token source».

## Consequences

**Positive**
- Адаптивність 360–1 280 px задається прямо в розмітці, багато готових прикладів.
- Один підхід до стилів на всі екрани.

**Negative**
- Нова залежність і крок збірки, довгі рядки класів у розмітці.
- Рішення прийнято до того, як побачено хоча б один екран; `screens` мають його поважати.

**Neutral**
- Перехід на CSS Modules пізніше означає переписування розмітки кожного екрана.

## Links

- Spec: [[../spec.md]] §6 NFR
- SAD: [[../sad.md]] §4
- Related ADR: [[0001-render-ui-on-the-server-with-client-islands-and-server-actions]]
