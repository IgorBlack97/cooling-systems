---
status: Accepted
owner: "Igor Black"
reviewers: []
updated_at: "2026-12-23"
feature_size: "n/a (foundation)"
ticket: "n/a"
---

# 0001 — Use TypeScript and Next.js as the application stack

- **Status:** Accepted
- **Date:** 2026-12-23
- **Deciders:** Igor Black (owner), survey foundation session

## Context

CRM для двох користувачів потребує сторінок із динамічними формами (випадні списки зі складу, розрахунок прибутку) і серверної логіки (FIFO, виплати). Запускається в одному контейнері на домашньому сервері. Мову і фреймворк пізніше змінити означає переписати проєкт.

## Decision drivers

- Одна мова для сторінок і серверної логіки, мінімум рухомих частин.
- Один контейнер на сервері Home Assistant (`docs/idea-brief.md` §5).
- Мейнстрімний стек із великою екосистемою тестів.

## Considered options

1. **TypeScript + Next.js (App Router)** — повний стек в одному застосунку.
2. **Python + FastAPI + окремий фронтенд** — два проєкти замість одного.
3. **PHP + Laravel** — зрілий стек; власник його не обирав під цей проєкт.

## Decision outcome

**Chosen:** TypeScript + Next.js. Одна мова й один контейнер; власник підтвердив набір (2026-12-23).

## Consequences

**Positive**
- Один застосунок, одна збірка, одна мова.
- Прості юніт-тести для чистих бізнес-правил.

**Negative**
- Next.js швидко змінюється; потрібне закріплення версій.

**Neutral**
- Перехід на інший стек пізніше означає переписування, дані (SQLite) лишаються.

## Links

- Brief: [[../idea-brief.md]]
- Map: [[../architecture-map.md]] Stack
- Related ADR: [[0002-organize-code-as-domain-app-infra-modules]], [[0003-store-data-in-sqlite-with-drizzle]]
