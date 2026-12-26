---
id: T10
title: "Показати попередження про картки у списку замовлень"
layer: "ui"
deps: ["T7"]
blocks: ["T11", "T12"]
acs: ["AC-10", "AC-11", "AC-11b", "AC-12"]
files_hint: ["src/modules/notifications/domain/warnings.ts", "src/modules/notifications/domain/warnings.test.ts", "src/modules/notifications/ui/card-warnings.tsx", "src/modules/notifications/actions/dismiss-warning.ts", "src/modules/notifications/index.ts", "src/app/orders/page.tsx", "tests/e2e/card-warnings.test.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T10 — Показати попередження про картки у списку замовлень

## Place in the sequence

- **Blocked by:** T7 — Писати й читати стан карток та відправника · **Blocks:** T11 — Додати налаштування Telegram у застосунок Home Assistant і документацію, T12 — Перевірити NFR і наскрізні сценарії з підробленим Telegram · **Wave:** 5.
- **Lane:** ділить `notifications/index.ts` з T3, T8 — послідовно.

## Why (user story)

> **As a** Власник
> **I want** бачити в CRM, що картки відстали або втрачені
> **So that** Підрядник не діяв за неправильними даними
>
> — `spec.md §4, US-05, verbatim` · [повний текст](../spec.md)

Ця задача — єдине, що бачить Власник, коли картки відстали.

## Inlined context

> | Попередження | Картка відстала, якщо її не вдається надіслати чи оновити довше 15 хвилин від першої невдалої спроби; черга без помилок попередження не дає. Недоступна вся група чи неправильні налаштування показуються одразу; втрачена картка — з номером замовлення | тут; AC-10, AC-11, AC-11b, AC-12 |
>
> — `sad.md §8, verbatim` · [повний текст](../sad.md)

> **UI.** Попередження малює серверний компонент, прибирає його серверна дія, як на решті екранів ([ADR-0001 проєкту](../../adr/0001-build-a-single-nextjs-app.md)); окремого рішення про UI не потрібно.
>
> — `sad.md §4, verbatim` · [повний текст](../sad.md)

> | Authentication | Нових входів і ролей немає; прибрати попередження може кожен, хто увійшов | [ADR-0005](../../adr/0005-sign-in-with-a-login-and-password.md) |
>
> — `sad.md §8, verbatim` · [повний текст](../sad.md)

>     Note over UI,A: Види попереджень можуть бути одночасно, самі по собі на екрані не оновлюються
>         else збій запису
>             UI-->>U: попередження лишається, повідомлення про помилку
>
> — `sad.md §6, «Critical flow 4», abridged` · [повний текст](../sad.md)

**Наявні компоненти:** `Alert`/`AlertDescription` (`src/shared/ui/alert.tsx`), `Button`, `useServerAction`, `FormAlert`. Нових примітивів не треба. Прецедент: `src/modules/orders/ui/orders-view.tsx`. `screens.md` для фічі немає.

- Рішення розбиття (не з upstream): `warnings(sender, cards, now)` — чиста функція; стан `off` → нічого. Відставання: `failed_since` старший за 15 хвилин і `lost_at` порожній. Дія `dismissWarning(orderId)` перевіряє вхід Zod і повертає `{ ok, ... }`, далі `revalidatePath("/orders")`.

**Fallback:** цього бракує або код суперечить: прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

| Column | Type | Constraints | Change |
|---|---|---|---|
| `notification_cards.failed_since`, `error`, `lost_at` | DATETIME / VARCHAR | NULL | read-only |
| `notification_cards.warning_dismissed_at` | DATETIME | NULL | пише дія |
| `notification_sender.state`, `error` | ENUM / VARCHAR | | read-only |

— `data-model.md §Entities, abridged` · [повний текст](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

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

- [ ] Тести й функція в `src/modules/notifications/domain/warnings.ts`
- [ ] Дія в `src/modules/notifications/actions/dismiss-warning.ts`
- [ ] Серверний компонент `src/modules/notifications/ui/card-warnings.tsx` з клієнтською кнопкою «Прибрати»
- [ ] Вставити над `OrdersView` у `src/app/orders/page.tsx`
- [ ] e2e у `tests/e2e/card-warnings.test.ts`: стан карток записати в тестову базу напряму

## Edge cases

| Case | Behaviour |
|---|---|
| Черга першого заповнення без помилок | Попередження немає |
| Налаштувань немає | Попередження немає, навіть якщо рядки карток лишилися |
| Кілька видів одночасно | Показуються всі |
| Дія кинула помилку | Попередження лишається, є повідомлення про помилку |

## Definition of Done

- [ ] unit-тести правил і e2e: три види попереджень видно у списку незалежно від фільтрів, прибране не повертається після перезавантаження.
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
