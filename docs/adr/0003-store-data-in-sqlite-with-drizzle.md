---
status: Accepted
owner: "Igor Black"
reviewers: []
updated_at: "2026-12-23"
feature_size: "n/a (foundation)"
ticket: "n/a"
---

# 0003 — Store data in SQLite with Drizzle

- **Status:** Accepted
- **Date:** 2026-12-23
- **Deciders:** Igor Black (owner), survey foundation session

## Context

Дані (партії, замовлення, виплати) лежать на домашньому сервері й після відмови від Excel стануть єдиною копією. Користувачів двоє, замовлень сотні. Вибір сховища визначає бекап і міграції.

## Decision drivers

- База на тому ж сервері, де працює застосунок (`docs/idea-brief.md` §5).
- Бекап поза сервером (вимога власника, механізм не вибрано).
- Мінімум операційної роботи для одного оператора.

## Considered options

1. **SQLite (один файл) + Drizzle ORM** — без окремого сервера бази; файл легко копіювати й реплікувати.
2. **PostgreSQL у контейнері** — потужніше, але ще один сервіс для підтримки.

## Decision outcome

**Chosen:** SQLite + Drizzle. Для двох користувачів достатньо, простий бекап. Гроші зберігаються цілими числами в копійках.

## Consequences

**Positive**
- Один файл, просте копіювання.
- Немає окремого сервера бази.

**Negative**
- Один процес запису; масштабування на багатьох користувачів не планується.
- Бекап має бути налаштований явно: механізм (реплікація в хмару чи вивантаження на Google Drive) ще не вирішено.

**Neutral**
- Перехід на PostgreSQL пізніше можливий через Drizzle, потрібна міграція даних.

## Links

- Brief: [[../idea-brief.md]] §6, §8
- Map: [[../architecture-map.md]] Datastores
- Related ADR: [[0001-use-typescript-and-nextjs-as-the-application-stack]]
