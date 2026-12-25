---
status: Accepted
owner: "Igor Black"
reviewers: []
updated_at: "2026-12-25"
feature_size: "M"
ticket: ""
---

# 0001 — Build cooling-crm as a single Next.js application

- **Status:** Accepted
- **Date:** 2026-12-25
- **Deciders:** Igor Black

## Context

Репозиторій порожній. Власнику потрібна локальна CRM для одного користувача, яка замінить Excel-таблицю з початку 2027 року.

## Decision drivers

- Обмеження власника (idea brief §5): React, Next.js, SQL.
- Короткий строк: перехід з 1 січня 2027.
- Застосунок має відкриватися на порту 4888 і лише з комп'ютера власника (spec AC-25).

## Considered options

1. **Один застосунок Next.js** — сторінки й серверна частина разом.
2. **React-клієнт і окремий API-сервер** — два застосунки й контракт між ними.

## Decision outcome

**Chosen:** Option 1: TypeScript, Next.js 16 (App Router), React 19, Node 24, pnpm, Tailwind CSS, shadcn/ui, Zod, Vitest, CI на GitHub Actions. Один користувач і один комп'ютер не виправдовують окремий API.

## Consequences

**Positive**
- Один процес, одна команда запуску, один набір залежностей.

**Negative**
- Серверна логіка прив'язана до Next.js.

**Neutral**
- Окремий API можна додати пізніше: розрахунки лежать у `domain/` і не залежать від фреймворку.

## Links

- Spec: [[../features/cooling-crm/spec.md]]
- Map: [[../architecture-map.md]]
- Related ADR: [[0002-organise-code-as-feature-modules]]
