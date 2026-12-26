---
id: T7
title: "Писати й читати стан карток та відправника"
layer: "infra"
deps: ["T2", "T5"]
blocks: ["T8", "T10"]
acs: ["AC-04", "AC-10", "AC-11", "AC-12c"]
files_hint: ["src/modules/notifications/data/cards.ts", "src/modules/notifications/data/sender.ts", "tests/integration/notification-storage.test.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T7 — Писати й читати стан карток та відправника

## Place in the sequence

- **Blocked by:** T2 — Перенести staged-міграції сповіщень у db/migrations, T5 — Вирішувати чистою функцією, яку картку обробляти наступною · **Blocks:** T8 — Виконувати один крок синхронізації картки, T10 — Показати попередження про картки у списку замовлень · **Wave:** 4.
- **Lane:** own lane.

## Why (user story)

> **As a** Власник
> **I want** бачити в CRM, що картки відстали або втрачені
> **So that** Підрядник не діяв за неправильними даними
>
> — `spec.md §4, US-05, verbatim` · [повний текст](../spec.md)

Ця задача зберігає все, з чого будуються попередження й продовження після перезапуску.

## Inlined context

> - Успіх: записати `message_id` і `sent_text`, скинути `unconfirmed`, `failed_since`, `retry_at`, `error`, `lost_at`, `warning_dismissed_at`; у тій самій транзакції записати `chat_id` відправника.
> - Загальний тимчасовий збій: поставити `failed_since` (якщо порожній) і `error` усім карткам, які зараз чекають на надсилання чи редагування, за потреби створивши рядки. Інакше попередження AC-10 порахувало б лише картку, яку відправник пробував.
> - Втрата: `lost_at`, `tried_order_updated_at`; нова спроба, коли `orders.updated_at` відрізняється від записаного. Повторна невдача скидає `warning_dismissed_at`.
> - Замовлення видалене до першого надсилання: рядок із `message_id IS NULL` видаляється.
> - Інша група: видаляються всі рядки `notification_cards` і зсувається межа (SAD §6, схема 5). Помилка в номері групи й повернення до правильної теж забуває картки, тож у старій групі з'являться другі; Власник обрав це 2026-12-26.
> - Тексти порівнює код, а не SQL: порівняння в `utf8mb4` не розрізняє регістр.
>
> — `data-model.md §Правила запису, verbatim` · [повний текст](../data-model.md)

> | Persistence | SQL у `data/`, параметри `?`, час у UTC. Відправник замовлення лише читає й не блокує їх | [ADR-0003](../../adr/0003-use-plain-sql-on-a-dedicated-mysql-container.md) |
>
> — `sad.md §8, verbatim` · [повний текст](../sad.md)

- Рішення розбиття (не з upstream): SQL лише в `data/`, параметри `?`; успіх картки й `chat_id` відправника пишуться через `withTransaction` з `@/shared/db`.

**Fallback:** цього бракує або код суперечить: прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

| Column | Type | Constraints | Change |
|---|---|---|---|
| `notification_cards.*` | див. data-model | UNIQUE `order_id`, FK → `orders` | read / write |
| `notification_sender.state` | ENUM `off`, `on`, `bad_settings`, `group_unavailable` | NOT NULL | read / write |
| `notification_sender.error`, `quiet_up_to_order_id`, `chat_id` | VARCHAR / BIGINT | див. data-model | read / write |

— `data-model.md §Entities, abridged` · [повний текст](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-04 — domain invariant

> **Given** замовлення має картку
> **When** його кілька разів поспіль змінюють, зокрема повертають попередній стан
> **Then** зміни не створюють нових карток (виняток: рідкісний дубль, якщо зв'язок обірвався під час першого надсилання; зайву Власник видаляє вручну), і після всіх змін вона показує останній збережений стан; проміжні стани можуть не з'являтися
>
> — `spec.md §5, AC-04, verbatim` · [повний текст](../spec.md)

### AC-10 — error

> **Given** картку, яка не є втраченою (AC-11), не вдається надіслати чи оновити довше 15 хвилин
> **When** Власник відкриває список замовлень
> **Then** він бачить попередження: скільки карток відстає та з якої причини; коли CRM наздогнала, попередження зникає
>
> — `spec.md §5, AC-10, verbatim` · [повний текст](../spec.md)

### AC-11 — domain invariant

> **Given** картку видалили з групи вручну або Telegram не дає редагувати саме її (відмова для всієї групи, як-от прибраний бот, не робить картки втраченими: див. AC-11b)
> **When** замовлення змінюють і CRM це виявляє
> **Then** нової картки CRM не створює, а показує попередження з номером замовлення, яке Власник може прибрати; після наступної зміни цього замовлення попередження з'являється знову
>
> — `spec.md §5, AC-11, verbatim` · [повний текст](../spec.md)

### AC-12c — edge: інша група

> **Given** картки вже є в одній групі
> **When** Власник указує в налаштуваннях іншу групу
> **Then** у новій групі заново з'являються картки всіх невидалених замовлень без звуку, як за AC-07; картки в старій групі CRM не чіпає, Власник прибирає їх вручну
>
> — `spec.md §5, AC-12c, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] Тести в `tests/integration/notification-storage.test.ts`
- [ ] `src/modules/notifications/data/cards.ts`: читання всіх, непідтверджена, успіх, відмова однієї, відставання всіх, втрата, видалення рядка, забути всі, прибрати попередження
- [ ] `src/modules/notifications/data/sender.ts`: читання, стан із причиною, межа, `chat_id`

## Edge cases

| Case | Behaviour |
|---|---|
| Друга вставка для того самого замовлення | Рядок оновлюється, дубля немає |
| Повторна відмова | `failed_since` не змінюється |
| Повторна невдача втраченої картки | `warning_dismissed_at` скидається |

## Definition of Done

- [ ] інтеграційні тести кожного правила запису проходять на тестовій базі.
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
