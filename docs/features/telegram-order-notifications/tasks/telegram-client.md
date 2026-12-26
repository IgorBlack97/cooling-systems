---
id: T6
title: "Додати клієнт Bot API і розбір його відмов"
layer: "infra"
deps: []
blocks: ["T8"]
acs: ["AC-11", "AC-11b", "AC-12"]
files_hint: ["src/modules/notifications/data/telegram.ts", "src/modules/notifications/domain/telegram-reply.ts", "src/modules/notifications/domain/telegram-reply.test.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T6 — Додати клієнт Bot API і розбір його відмов

## Place in the sequence

- **Blocked by:** — · **Blocks:** T8 — Виконувати один крок синхронізації картки · **Wave:** 1.
- **Lane:** own lane.

## Why (user story)

> **As a** Власник
> **I want** бачити в CRM, що картки відстали або втрачені
> **So that** Підрядник не діяв за неправильними даними
>
> — `spec.md §4, US-05, verbatim` · [повний текст](../spec.md)

Ця задача відрізняє збій однієї картки від збою всієї групи, щоб попередження називало правильну причину.

## Inlined context

>     alt тимчасовий збій або перевищено темп
>     else група недоступна або налаштування неправильні
>     else повідомлення зникло або не редагується
>     else інша відмова по цій картці
>
> — `sad.md §6, «Critical flow 2», abridged` · [повний текст](../sad.md)

> | Секрети | Ключ бота лише в налаштуваннях Home Assistant і змінних середовища процесу. Адреса запиту Bot API містить ключ, тому помилки `fetch` очищаються перед записом у журнал чи базу | тут; [CLAUDE.md](../../../../CLAUDE.md) «Safety» |
>
> — `sad.md §8, verbatim` · [повний текст](../sad.md)

> | Testing | Правила — unit-тестами без бази; відправник — інтеграційними на тестовій базі з підробленим Telegram (адреса API підміняється лише змінною середовища, не налаштуванням застосунку) | тут |
>
> — `sad.md §8, verbatim` · [повний текст](../sad.md)

> | Помилки | Прохід відправника перехоплює все й не зупиняє CRM; кожен запит має обмеження часу; пауза між повторами при загальному збої не більше 60 секунд. Серверна дія повертає `{ ok, ... }`, як решта | тут; [ADR-0002 проєкту](../../adr/0002-organise-code-as-feature-modules.md) |
>
> — `sad.md §8, verbatim` · [повний текст](../sad.md)

- Рішення розбиття (не з upstream): класи відповіді: `ok` (зокрема «message is not modified»); `lost` («message to edit not found», «message can't be edited»); `bad_settings` (401, 404, «chat not found»); `group_unavailable` (403, `migrate_to_chat_id`); `temporary` (мережа, тайм-аут 10 с, 5xx, 429 з `retry_after`); `card_refused` (решта 400). Тексти відмов узяті не з цього репозиторію: звірити з T1.

- Рішення розбиття (не з upstream): методи `sendMessage` (з `disable_notification`), `editMessageText`, `getChat`; `getUpdates` не викликається ніде. Базова адреса — `https://api.telegram.org`, підміняється лише `TELEGRAM_API_URL`.

**Fallback:** цього бракує або код суперечить: прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-11 — domain invariant

> **Given** картку видалили з групи вручну або Telegram не дає редагувати саме її (відмова для всієї групи, як-от прибраний бот, не робить картки втраченими: див. AC-11b)
> **When** замовлення змінюють і CRM це виявляє
> **Then** нової картки CRM не створює, а показує попередження з номером замовлення, яке Власник може прибрати; після наступної зміни цього замовлення попередження з'являється знову
>
> — `spec.md §5, AC-11, verbatim` · [повний текст](../spec.md)

### AC-11b — error: недоступна вся група

> **Given** бота прибрали з групи або група йому недоступна
> **When** замовлення створюють чи змінюють
> **Then** жодна картка не вважається втраченою; Власник бачить причину в попередженні, а після виправлення картки оновлюються самі
>
> — `spec.md §5, AC-11b, verbatim` · [повний текст](../spec.md)

### AC-12 — error

> **Given** налаштування Telegram на сервері відсутні або неправильні
> **When** Власник відкриває CRM і працює із замовленнями
> **Then** CRM працює як завжди; коли налаштувань немає, попередження немає, а коли вони неправильні, Власник одразу, без 15 хвилин з AC-10, бачить причину у списку замовлень; після виправлення пропущене надсилається без звуку
>
> — `spec.md §5, AC-12, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] Тести розбору в `src/modules/notifications/domain/telegram-reply.test.ts`
- [ ] `classifyReply` у `src/modules/notifications/domain/telegram-reply.ts`
- [ ] Клієнт на `fetch` із `AbortSignal.timeout` у `src/modules/notifications/data/telegram.ts`; тексти помилок очищати від ключа

## Edge cases

| Case | Behaviour |
|---|---|
| `fetch` кидає помилку з адресою запиту | У причині ключа немає |
| Відповідь не JSON | `temporary` |
| 429 з `retry_after` | `temporary` із цією паузою |

## Definition of Done

- [ ] unit-тести розбирають кожен клас відповіді; жодне повідомлення про помилку клієнта не містить ключа бота.
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
