---
status: Accepted
owner: "Igor Black"
reviewers: []
updated_at: "2026-12-25"
feature_size: "M"
ticket: ""
---

# 0003 — Use plain SQL on a dedicated MySQL container

- **Status:** Accepted
- **Date:** 2026-12-25
- **Deciders:** Igor Black

## Context

Власник хоче працювати з MySQL звичайним SQL і бачити дані в MySQL Workbench. Наявний локальний MySQL — контейнер `mysql-db` стороннього робочого проєкту з портом 3306, відкритим на всіх інтерфейсах.

## Decision drivers

- Дані CRM не повинні залежати від стороннього проєкту.
- Доступ лише з комп'ютера власника (spec AC-25, §6.1).
- Узгодженість складу: жодного від'ємного залишку (spec §6).
- Власник читає SQL і не хоче нових абстракцій над ним.

## Considered options

1. **Окремий контейнер MySQL** — `127.0.0.1:3307`, власний volume.
2. **Наявний контейнер `mysql-db`** — окрема база й користувач.
3. **Доступ через Kysely або ORM** — типізовані запити замість SQL-рядків.

## Decision outcome

**Chosen:** Option 1 з `mysql2` і звичайним SQL (Option 3 відхилено власником). MySQL 8.4; міграції `dbmate` у `db/migrations/` з блоками `migrate:up` / `migrate:down`; ключі `BIGINT UNSIGNED AUTO_INCREMENT`; гроші `DECIMAL` + `decimal.js`; зміна складу — транзакція з `SELECT ... FOR UPDATE`.

## Consequences

**Positive**
- Дані ізольовані, порт не видно з мережі.
- Запити можна скопіювати в Workbench і виконати.

**Negative**
- Помилка в назві колонки виявиться лише під час виконання чи в інтеграційному тесті.
- Типи рядків результату пишуться вручну.
- Ще один контейнер, і без запущеного Docker CRM не працює.
- Резервних копій немає: видалення volume стирає дані.

**Neutral**
- Перехід на інший сервер MySQL — це зміна рядка з'єднання та перенесення даних.

## Links

- Spec: [[../features/cooling-crm/spec.md]]
- Map: [[../architecture-map.md]]
- Related ADR: [[0001-build-a-single-nextjs-app]]
