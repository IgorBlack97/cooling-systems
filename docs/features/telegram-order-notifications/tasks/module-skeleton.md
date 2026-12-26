---
id: T3
title: "Створити каркас модуля notifications і довести, що збірка приймає запуск відправника"
layer: "wiring"
deps: []
blocks: ["T4", "T8"]
acs: ["AC-13"]
files_hint: ["src/instrumentation.ts", "src/modules/notifications/index.ts", "src/modules/notifications/worker/", "src/modules/orders/index.ts", "src/modules/orders/data/cards.ts", "tests/integration/"]
owner: "Igor Black"
estimate: "M"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T3 — Створити каркас модуля notifications і довести, що збірка приймає запуск відправника

## Place in the sequence

- **Blocked by:** — · **Blocks:** T4 — Скласти текст картки замовлення, T8 — Виконувати один крок синхронізації картки · **Wave:** 1.
- **Lane:** ділить `notifications/index.ts` з T8, T10.

## Why (user story)

> **As a** Власник
> **I want** вмикати сповіщення налаштуваннями сервера
> **So that** копія CRM не чіпала справжню групу
>
> — `spec.md §4, US-06, verbatim` · [повний текст](../spec.md)

Ця задача дає точку запуску, яка без налаштувань нічого не робить, і читання замовлень для карток.

## Inlined context

> | Модуль `orders` через `index.ts` тягне у відправника компоненти й серверні дії, і збірка може це не прийняти | Medium | Перевірити першим кроком реалізації: `pnpm build` і `docker/smoke.sh` | Розробник |
>
> — `sad.md §11, verbatim` · [повний текст](../sad.md)

> Новий модуль `notifications` за наявним поділом на шари ([ADR-0002 проєкту](../../adr/0002-organise-code-as-feature-modules.md)). Модуль `orders` лише віддає йому дані замовлень через свій `index.ts`; дії над замовленнями не змінюються. Тека `worker/` — свідоме відхилення від чотирьох шарів: фоновий цикл не є ні серверною дією, ні запитом до бази, ні чистою функцією. Клієнт Bot API лежить у `data/` як доступ до зовнішнього сховища карток.
>
> — `sad.md §5, verbatim` · [повний текст](../sad.md)

> ├── instrumentation.ts          запускає відправника разом із сервером
>     └── orders/data/            новий запит: номер, стан, ТТН, назва, видалення, час зміни
>
> — `sad.md §5, Internal decomposition, abridged` · [повний текст](../sad.md)

> **Chosen:** Option 1. Не потрібні окрема збірка, ще один процес і спільна бібліотека між двома програмами. Увесь незавершений стан лежить у базі, тому перезапуск процесу нічого не губить.
>
> — `adr/0001, Decision outcome, verbatim` · [повний текст](../adr/0001-run-the-card-sender-inside-the-crm-process.md)

- Рішення розбиття (не з upstream): змінні середовища — `TELEGRAM_BOT_TOKEN` і `TELEGRAM_CHAT_ID`. `register()` запускає відправник лише коли `process.env.NEXT_RUNTIME === "nodejs"`, імпортом усередині умови. Обидві порожні — жодного запиту й жодного таймера. Повторний виклик не запускає другий цикл.

- Рішення розбиття (не з upstream): `listCardOrders()` повертає `id, status, ttn, kitName, deletedAt, updatedAt` усіх замовлень, разом із видаленими. `index.ts` модуля `orders` також віддає `STATUS_LABELS` і тип `OrderStatus`. Якщо збірка не приймає імпорт через `index.ts`, зупинитися й запитати Власника: обхід порушує правило CLAUDE.md про імпорт модулів.

**Fallback:** цього бракує або код суперечить: прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-13 — authorization

> **Given** CRM на комп'ютері Власника працює з копією серверних даних
> **When** у ній створюють або змінюють замовлення
> **Then** у Групу замовлень нічого не надсилається і жодна картка не змінюється
>
> — `spec.md §5, AC-13, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] `listCardOrders()` і тип `CardOrder` у `src/modules/orders/data/cards.ts`, експорт з `src/modules/orders/index.ts`
- [ ] `src/modules/notifications/worker/start.ts` з `startSender()` (поки без циклу) та `src/modules/notifications/index.ts`
- [ ] `src/instrumentation.ts` з `register()`
- [ ] Інтеграційний тест запиту, потім `pnpm build`, `docker build` і `docker/smoke.sh`

## Edge cases

| Case | Behaviour |
|---|---|
| Налаштувань немає (копія на комп'ютері Власника) | Відправник не робить жодного запиту |
| Збірка йде без бази | `register()` під час `pnpm build` не торкається бази й мережі |

## Definition of Done

- [ ] `pnpm build` і `docker/smoke.sh` проходять із `src/instrumentation.ts`, який через `index.ts` запускає порожній відправник; інтеграційний тест `listCardOrders` повертає й видалені замовлення.
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
