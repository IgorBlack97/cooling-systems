---
status: Accepted
owner: "Igor Black"
reviewers: []
updated_at: "2026-12-23"
feature_size: "n/a (foundation)"
ticket: "n/a"
---

# 0002 — Organize code as domain/app/infra modules

- **Status:** Accepted
- **Date:** 2026-12-23
- **Deciders:** Igor Black (owner), survey foundation session

## Context

Бізнес-правила (FIFO по партіях, коефіцієнт 0,93, виплата − 100 грн, повернення) мають бути перевірені тестами й не залежати від сторінок чи бази. Стиль організації коду важко змінити, коли код вже розрісся.

## Decision drivers

- Правила прибутку й виплат мають бути тестовані без бази й без UI.
- Історія з Excel і нові правила співіснують (заморожені й нові розрахунки).

## Considered options

1. **Модулі `src/modules/<m>/{domain,app,infra}`** — правила в `domain`, сценарії в `app`, база в `infra`.
2. **Лише `src/app` із логікою в сторінках і SQL у компонентах** — найменше файлів, правила змішані з UI.

## Decision outcome

**Chosen:** модулі domain/app/infra. Правила виплат і FIFO легко тестувати як чисті функції.

## Consequences

**Positive**
- Юніт-тести правил без бази.
- Зрозуміло, куди класти нову логіку.

**Negative**
- Більше файлів і шарів для невеликого застосунку.

**Neutral**
- Спрощення до одного шару можливе пізніше без зміни даних.

## Links

- Brief: [[../idea-brief.md]] §2
- Map: [[../architecture-map.md]] Module inventory
- Related ADR: [[0001-use-typescript-and-nextjs-as-the-application-stack]]
