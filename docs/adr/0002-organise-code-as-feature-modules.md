---
status: Accepted
owner: "Igor Black"
reviewers: []
updated_at: "2026-12-25"
feature_size: "M"
ticket: ""
---

# 0002 — Organise the code as feature modules with a pure domain layer

- **Status:** Accepted
- **Date:** 2026-12-25
- **Deciders:** Igor Black

## Context

Пізніше окремими завданнями додадуться статистика та вкладка підрядника. Формули розрахунку мають перевірятися окремо від екранів і бази.

## Decision drivers

- Точність розрахунків ≤ 0,01 грн з автоматичними перевірками (spec §6).
- Проста реалізація (idea brief §7).
- Нові розділи додаються окремими запитами.

## Considered options

1. **Модулі за темами** — `inventory`, `orders`, `settings`, у кожному `domain/data/actions/ui`.
2. **Теки за типом файлів** — спільні `components/`, `lib/`, `actions/`.
3. **Повна гексагональна архітектура** — порти, адаптери, інтерфейси репозиторіїв.

## Decision outcome

**Chosen:** Option 1. Формули лежать у `domain/` як чисті функції, а зайвих інтерфейсів немає. `src/app/` містить лише маршрути. Модулі викликають один одного напряму через `index.ts`. Серверні дії повертають `{ ok: true, data }` або `{ ok: false, fieldErrors, message }`.

## Consequences

**Positive**
- Новий розділ — це нова тека, яка не зачіпає наявні.
- Формули тестуються без бази й браузера.

**Negative**
- Для дрібних модулів на кшталт `settings` чотири теки — надлишок.

**Neutral**
- Межі між модулями тримаються на домовленості та рев'ю.

## Links

- Spec: [[../features/cooling-crm/spec.md]]
- Map: [[../architecture-map.md]]
- Related ADR: [[0001-build-a-single-nextjs-app]]
