---
status: living
updated_at: "2026-12-23"
---

# Roadmap — cooling-systems

> **A decomposition, not a promise.** The overall idea broken into incremental steps: what each
> step is, where it comes from, how big it is — or that nobody has looked at it yet — and in which
> order, and parallel lanes, we walk them. **No dates** (except shipped history), **no scores** —
> order is the prioritization. The *solution* for any step lives in its `docs/features/<slug>/`
> spec, not here.

## Destination

Власник і його батько ведуть у веб-CRM склад запчастин по партіях, замовлення з автоматичним списанням і розрахунком прибутку та виплат татові, і таблиця Excel більше не потрібна.

## Steps

| # | Step | Source | Size | Status |
|---|---|---|:---:|---|
| 1 | Каркас проєкту: застосунок збирається, запускається, тести й міграції працюють | `docs/architecture-map.md` "## Stack" | S | idea |
| 2 | Вхід двома акаунтами з однаковими правами | `docs/idea-brief.md` "## 3. Users" | S | building → [cooling-systems](features/cooling-systems/spec.md) |
| 3 | Склад по партіях: додати компоненти й закупівельні партії, бачити залишок і суму вкладень | `docs/idea-brief.md` "## 2. Problem" | M | building → [cooling-systems](features/cooling-systems/spec.md) |
| 4 | Замовлення зі складу: вибір партій (лише з залишком), FIFO з розбиттям між партіями, номер замовлення, ТТН, статуси, прибуток (× 0,93) | `docs/idea-brief.md` "## 2. Problem" | L | building → [cooling-systems](features/cooling-systems/spec.md) |
| 5 | Пресети комплектів і вага друку: заповнити замовлення з набору та підкоригувати | `docs/idea-brief.md` "## 2. Problem" | S | building → [cooling-systems](features/cooling-systems/spec.md) |
| 6 | Виплати татові: прибуток після комісій − 100 грн, статус «віддано / не віддано» | `docs/idea-brief.md` "## 2. Problem" | S | building → [cooling-systems](features/cooling-systems/spec.md) |
| 7 | Розділ «Повернено»: повернений комплект іде в нове замовлення з новим ТТН | `docs/idea-brief.md` "## 2. Problem" | M | building → [cooling-systems](features/cooling-systems/spec.md) |
| 8 | Панель керування: залишки, скільки комплектів можна зібрати, закуплено/продано на, що закінчується | `docs/idea-brief.md` "## 7. Recommendation" | M | building → [cooling-systems](features/cooling-systems/spec.md) |
| 9 | Перенесення історії та залишків із Excel замороженими як є | `docs/idea-brief.md` "## 2. Problem" | L | building → [cooling-systems](features/cooling-systems/spec.md) |
| 10 | Деплой на сервер Home Assistant: контейнер, Cloudflare, захищений доступ, бекап поза сервером | `docs/idea-brief.md` "## 6. Risks" | M | building → [cooling-systems](features/cooling-systems/spec.md) |
| 11 | Перехід з Excel: паралельна робота, звірка, відмова від таблиці → see [Not yet specified](#not-yet-specified) | `docs/idea-brief.md` "## 8. Open questions" | fog | idea |

## Not yet specified

| Area | What we'd have to learn | Blocks | How it gets sharpened |
|---|---|:---:|---|
| Перехід з Excel | як визначити, що CRM відповідає реальності: звірка залишків із полицею, баланс виплат із татом, скільки часу працювати паралельно | 11 | розмова з власником після кроків 9 і 10 |

## Out of scope

- Облік товару «на реалізації в магазині» до продажу — власник вносить його як замовлення після продажу (`docs/idea-brief.md` "## 5. Out of scope").
- Різні рівні прав доступу — обидва акаунти рівні.
- Перерахунок старої історії за FIFO та 0,93 — історія переноситься замороженою.

## Open decisions

| # | Question | Type | Owner | Blocks |
|---|---|:---:|:---:|:---:|
| D1 | Який механізм бекапу бази поза сервером: Google Drive, Cloudflare чи інше? | grilling | human | 10 |
| D2 | Яка саме схема Cloudflare (тунель до застосунку чи фронтенд з API на сервері) і який шар захисту перед застосунком? | research | agent | 10 |
| D3 | Чи мінімізувати персональні дані клієнтів (наприклад, видаляти адресу після доставки)? | grilling | human | 4 |
| D4 | Чи однозначно зіставляються кольори клітинок зі статусами замовлень і виплат? | research | agent | 9 |
| D5 | Що в колонці «Тато» та на аркуші «Черга»; чи правило «− 100» діяло завжди? | research | agent | 9 |

## Decisions so far

- Стек TypeScript + Next.js → [`ADR-0001`](adr/0001-use-typescript-and-nextjs-as-the-application-stack.md)
- Модульна структура domain/app/infra → [`ADR-0002`](adr/0002-organize-code-as-domain-app-infra-modules.md)
- SQLite + Drizzle → [`ADR-0003`](adr/0003-store-data-in-sqlite-with-drizzle.md)
- Прибуток × 0,93, виплата татові − 100 грн, FIFO по партіях, заморожена історія → [`idea-brief.md`](idea-brief.md) §2

## Dependency graph

```mermaid
flowchart LR
  s1["1 · Skeleton"] -->|project must exist| s2["2 · Login"]
  s1 -->|project must exist| s3["3 · Stock"]
  s1 -->|container needs the app| s10["10 · Deploy"]
  s2 -->|protected access needs accounts| s10
  s3 -->|orders consume batches| s4["4 · Orders"]
  s3 -->|dashboard reads stock| s8["8 · Dashboard"]
  s4 -->|presets fill an order| s5["5 · Presets"]
  s4 -->|payout is per order| s6["6 · Payouts"]
  s4 -->|return reuses an order| s7["7 · Returns"]
  s4 -->|dashboard reads sales| s8
  s5 -->|kits count needs presets| s8
  s4 -->|import creates orders| s9["9 · Import"]
  s6 -->|payout status is imported| s9
  s10 -->|real data only after backup and access| s9
  s9 -->|cutover needs imported data| s11["11 · Cutover (fog)"]
  s10 -->|cutover needs deployment| s11
```

## Execution path

| Wave | Steps | Zone per step (why parallel-safe) | Unlocks |
|:---:|---|---|---|
| 1 | 1 | project root (new) | 2, 3, 10 |
| 2 | 2 ∥ 3 | 2: `src/modules/auth` (new) · 3: `src/modules/inventory` (new) (disjoint) | 4, 10 |
| 3 | 4 ∥ 10 | 4: `src/modules/orders` (new) · 10: `Dockerfile` and deploy config (new) (disjoint) | 5, 6, 7, 8, 9 |
| 4 | 5 ∥ 6 ∥ 7 | 5: `src/modules/orders/presets` (new) · 6: `src/modules/payouts` (new) · 7: `src/modules/returns` (new) (disjoint) | 8, 9 |
| 5 | 8 ∥ 9 | 8: `src/app/dashboard` (new) · 9: `src/modules/import` (new) (disjoint) | 11 |

## Shipped

| Step | Shipped | Link |
|---|---|---|
