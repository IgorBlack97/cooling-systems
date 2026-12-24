---
status: Accepted
owner: "Igor Black"
reviewers: ["Tech Lead"]
updated_at: "2026-12-24"
feature_size: "XL"
ticket: "n/a"
---

# 0009 — Split modules into inventory, orders, payouts, dashboard, import and auth

- **Status:** Accepted
- **Date:** 2026-12-24
- **Deciders:** Igor Black (owner), design session

## Context

Карта каркасу (`docs/architecture-map.md`) перелічує `inventory`, `orders` (разом із пресетами), `payouts`, `returns`, `import` і `auth`. Рішенням Власника 2026-12-24 повернення комплекту оформлюється скасуванням замовлення, тож `returns` не потрібен (у `src/modules/returns` лише порожні папки). Панель керування читає склад, замовлення й виплати разом. Правило AC-73 («компонент у неархівованому пресеті архівувати не можна») змушує склад знати про пресети, а `orders` уже залежать від `inventory`.

## Decision drivers

- Відсутність циклів залежностей між модулями (ADR-0008: напрямок `orders` → `inventory`, `payouts`).
- Правила не в сторінках: панель потребує власної чистої функції «скільки комплектів можна зібрати».
- Модулі мають лишатися невеликими й відповідати `docs/adr/0002` проєкту (domain/app/infra).

## Considered options

1. **`auth`, `inventory` (з пресетами), `orders`, `payouts`, `dashboard`, `import`; `returns` прибрати** — пресет є комплектацією з компонентів, тож живе в `inventory`; панель є окремим модулем без власних таблиць.
2. **Як у карті каркасу: пресети в `orders`, панель у сторінці чи `orders`** — менше модулів, але AC-73 створює цикл `inventory` ↔ `orders` або дублює перевірку, а логіка панелі потрапляє в сторінку.

## Decision outcome

**Chosen:** варіант 1.

| Модуль | Шари | Відповідальність |
|---|---|---|
| `auth` | app, infra | акаунти, сесії, блокування входу (за ADR-0003) |
| `inventory` | domain, app, infra | компоненти, магазини, партії, розподіли, FIFO, залишки, пороги, пресети |
| `orders` | domain, app, infra | замовлення, джерела, налаштування (коефіцієнт, ціна грама), статуси, скасування, збиток, знімки грошей |
| `payouts` | domain, app, infra | виплата `due`/`given`, баланс Батька |
| `dashboard` | domain, app | лише читає: залишки, закуплено й продано, комплекти за пресетами, «закінчується» |
| `import` | domain, app, infra | разове перенесення з Excel |

Залежності йдуть в один бік: `orders` → `inventory`, `payouts`; `dashboard` → `inventory`, `orders`; `import` → `inventory`, `orders`, `payouts`; `payouts` і `inventory` не залежать від `orders`. Модуль `returns` прибирається: оновити `CLAUDE.md`, `docs/architecture-map.md` і видалити порожні папки `src/modules/returns` має Власник або окремий крок (цей документ їх не змінює).

## Consequences

**Positive**
- Немає циклів; правило AC-73 живе в одному модулі.
- Правило «скільки комплектів» лежить у `domain` панелі й тестується без бази.

**Negative**
- Відхилення від карти каркасу: пресети в `inventory`, новий `dashboard`, прибраний `returns`; розрахунок прибутку й виплати виконує `orders` (ADR-0005), а `payouts` лише зберігає `due`/`given` і рахує баланс (карта кладе виплату цілком у `payouts`); `CLAUDE.md` також застарів у частині модулів і стилів (§11 SAD).
- Шість модулів для невеликого застосунку: більше файлів і шарів (як і зазначено в ADR проєкту 0002).

**Neutral**
- Об'єднати чи розділити модулі пізніше можна без зміни даних.

## Links

- Spec: [[../spec.md]] AC-34…AC-37, AC-73; §3
- SAD: [[../sad.md]] §5
- Related ADR: [[0008-share-one-transaction-across-modules-through-a-unit-of-work]]
