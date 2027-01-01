---
status: living
updated_at: "2027-01-01"
---

# Roadmap — cooling-systems

> **A decomposition, not a promise.** The overall idea broken into incremental steps: what each
> step is, where it comes from, how big it is — or that nobody has looked at it yet — and in which
> order, and parallel lanes, we walk them. **No dates** (except shipped history), **no scores** —
> order is the prioritization. The *solution* for any step lives in its `docs/features/<slug>/`
> spec, not here.

## Destination

Власник веде весь цикл замовлень на системи охолодження (партії запчастин, замовлення, собівартість, розрахунки з підрядником і підсумки) у власній CRM замість Excel, а підрядник бачить там свої суми.

## Steps

| # | Step | Source | Size | Status |
|---|---|---|:---:|---|
| 1 | Каркас проєкту: застосунок, база, міграції та тести запускаються | `architecture-map.md` § Stack | S | shipped |
| 2 | Облік замовлень: склад партій, замовлення з розрахунком, борг підряднику, налаштування, пошук → [`cooling-crm`](./features/cooling-crm/spec.md) | `idea-brief.md` § 2. Problem | M | shipped |
| 3 | Статистика: порівняння років і рік по місяцях → [`statistics`](./features/statistics/README.md) | `idea-brief.md` § 5. Out of scope | M | shipped |
| 4 | Вкладка підрядника → see [Not yet specified](#not-yet-specified) | `idea-brief.md` § 3. Users | fog | idea |
| 5 | Сервер зі входом: застосунок Home Assistant → [`operations.md`](./operations.md) | `features/cooling-crm/spec.md` § 8. Open questions | M | shipped |
| 6 | Картки замовлень у групі Telegram → [`telegram-order-notifications`](./features/telegram-order-notifications/spec.md) | `features/telegram-order-notifications/spec.md` | M | shipped |

## Not yet specified

| Area | What we'd have to learn | Blocks | How it gets sharpened |
|---|---|:---:|---|
| Вкладка підрядника | що саме бачить підрядник і чи треба ховати від нього решту CRM: зараз кожен користувач сервера бачить усе | 4 | розмова з власником |

## Out of scope

- Імпорт Excel-таблиці: вона лише орієнтир.
- Облік товару під реалізацією: власник не вніс його в роадмап.
- Відновлення скасованого замовлення: замість нього створюється нове.
- Резервне копіювання засобами CRM: власник вирішив, що в першій версії воно не потрібне.

## Open decisions

| # | Question | Type | Owner | Blocks |
|---|---|:---:|:---:|:---:|
| — | Відкритих рішень немає | — | — | — |

## Decisions so far

- Уся перша версія є одним кроком → [`features/cooling-crm/spec.md`](./features/cooling-crm/spec.md)
- Один застосунок Next.js → [`ADR-0001`](./adr/0001-build-a-single-nextjs-app.md)
- CRM на сервері — застосунок Home Assistant за Cloudflare Tunnel → [`ADR-0004`](./adr/0004-publish-as-a-home-assistant-app-behind-cloudflare-access.md), вхід за логіном і паролем → [`ADR-0005`](./adr/0005-sign-in-with-a-login-and-password.md)
- Код організовано модулями за функціями → [`ADR-0002`](./adr/0002-organise-code-as-feature-modules.md)
- Звичайний SQL в окремому контейнері MySQL → [`ADR-0003`](./adr/0003-use-plain-sql-on-a-dedicated-mysql-container.md)

## Dependency graph

```mermaid
flowchart LR
  s1["1 · Каркас"] -->|"немає куди будувати без застосунку й бази"| s2["2 · Облік замовлень"]
  s2 -->|"статистика рахується з даних замовлень"| s3["3 · Статистика"]
  s2 -->|"показує суми із замовлень"| s4["4 · Вкладка підрядника"]
  s2 -->|"нема чого розміщувати без застосунку"| s5["5 · Сервер зі входом"]
  s2 -->|"картки показують замовлення"| s6["6 · Картки в Telegram"]
```

## Execution path

Кроки з `fog` не входять у хвилі, доки їх не сформульовано.

| Wave | Steps | Zone per step (why parallel-safe) | Unlocks |
|:---:|---|---|---|
| 1 | 1 | корінь репозиторію, `src/shared/` (new) | 2 |
| 2 | 2 | `src/modules/` (new), `src/app/` (new), `db/migrations/` (new) | 3, 4, 5, 6 |
| 3 | 5 | `Dockerfile`, `docker/`, `home-assistant/`, `src/proxy.ts` | — |
| 3 | 6 | `src/modules/notifications/` (new), `db/migrations/`, `home-assistant/` | — |

## Shipped

| Step | Shipped | Link |
|---|---|---|
| 1 · Каркас | 2026-12-25 | [architecture-map](./architecture-map.md) |
| 2 · Облік замовлень | 2026-12-25 | [changelog](./features/cooling-crm/changelog.md) |
| 5 · Сервер зі входом | 2026-12-26 | [operations](./operations.md) |
| 6 · Картки в Telegram | 2026-12-26 | [changelog](./features/telegram-order-notifications/changelog.md) |
| 3 · Статистика | 2027-01-01 | [changelog](./features/cooling-crm/changelog.md) |
