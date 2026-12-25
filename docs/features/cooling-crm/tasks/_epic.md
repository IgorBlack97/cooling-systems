# Epic — cooling-crm

> **Spec:** [spec.md](../spec.md) · **Design:** [sad.md](../sad.md) · **Data model:** [data-model.md](../data-model.md) · **Screens:** [screens.md](../screens.md) · **ADRs:** [adr/](../adr/) · **API:** окремого HTTP API немає (sad §4)

## Goal

Локальна CRM, у якій з 2027-01-01 ведеться весь цикл без паралельної таблиці: партії, замовлення з автоматичними собівартістю й сумою підряднику, залишки та борг (spec §2).

## Scope

- **In:** модулі `inventory`, `orders`, `settings`, `shared`, маршрути `src/app/`, міграції.
- **Out:** перенесення даних із таблиці, статистика, вхід і вкладка Підрядника, хостинг, реалізація, відновлення замовлень, резервні копії (spec §3).

## Task map

```mermaid
flowchart LR
    T1[T1 promote-migrations]
    T2[T2 money-and-transaction]
    T3[T3 ui-foundation]
    T4[T4 host-guard]
    T5[T5 settings-module]
    T6[T6 inventory-domain]
    T7[T7 inventory-batches]
    T8[T8 inventory-ui]
    T9[T9 inventory-order-parts]
    T10[T10 orders-domain]
    T11[T11 orders-create]
    T12[T12 orders-update]
    T13[T13 orders-cancel-delete-paid]
    T14[T14 orders-list-queries]
    T15[T15 orders-list-page]
    T16[T16 orders-list-actions]
    T17[T17 order-form-new]
    T18[T18 order-form-parts]
    T19[T19 order-page-existing]
    T20[T20 nfr-checks]
    T1 --> T5
    T2 --> T5
    T3 --> T5
    T2 --> T6
    T1 --> T7
    T2 --> T7
    T6 --> T7
    T3 --> T8
    T7 --> T8
    T7 --> T9
    T2 --> T10
    T9 --> T11
    T10 --> T11
    T11 --> T12
    T11 --> T13
    T1 --> T14
    T10 --> T14
    T3 --> T15
    T14 --> T15
    T12 --> T16
    T13 --> T16
    T15 --> T16
    T3 --> T17
    T5 --> T17
    T10 --> T17
    T11 --> T17
    T9 --> T18
    T17 --> T18
    T12 --> T19
    T13 --> T19
    T18 --> T19
    T4 --> T20
    T5 --> T20
    T8 --> T20
    T16 --> T20
    T19 --> T20
```

## Tasks

Статуси — у [tracker.md](./tracker.md). Машинний контракт: [tasks.json](../tasks.json).

| # | Task | Layer | Blocked by | DoD (short) |
|---|---|---|---|---|
| T1 | [Перенести staged-міграції в db/migrations](./promote-migrations.md) | migration | — | міграції застосовуються й відкочуються |
| T2 | [Додати грошові функції та обгортку транзакції в shared](./money-and-transaction.md) | infra | — | unit-тести грошей зелені |
| T3 | [Додати спільні UI-компоненти, навігацію та екран несправності](./ui-foundation.md) | ui | — | компоненти й навігація є, build зелений |
| T4 | [Відхиляти запити з чужим заголовком Host](./host-guard.md) | wiring | — | чужий Host отримує 403 |
| T5 | [Реалізувати модуль налаштувань і сторінку /settings](./settings-module.md) | app | T1, T2, T3 | ставки зберігаються з перевіркою |
| T6 | [Написати доменні правила партій](./inventory-domain.md) | domain | T2 | unit-тести правил зелені |
| T7 | [Реалізувати SQL і серверні дії партій](./inventory-batches.md) | app | T1, T2, T6 | дії партій покриті інтеграційними тестами |
| T8 | [Зробити сторінку складу та діалоги партії](./inventory-ui.md) | ui | T3, T7 | склад і діалоги працюють за SCR-03/04 |
| T9 | [Додати взяття та повернення запчастин замовлення](./inventory-order-parts.md) | infra | T7 | залишки коригуються в транзакції |
| T10 | [Написати формулу замовлення, перевірку полів і правила станів](./orders-domain.md) | domain | T2 | unit-тести формули та правил зелені |
| T11 | [Реалізувати створення замовлення та перевірку повтору ТТН](./orders-create.md) | app | T9, T10 | створення атомарне, дубль не списує |
| T12 | [Реалізувати зміну замовлення та його стану](./orders-update.md) | app | T11 | зміни зберігаються, заборони діють |
| T13 | [Реалізувати скасування, видалення та позначку виплати](./orders-cancel-delete-paid.md) | app | T11 | скасування/видалення повертають штуки раз |
| T14 | [Написати запити списку, боргу та пошуку](./orders-list-queries.md) | infra | T1, T10 | борг і відбори покриті тестами |
| T15 | [Зробити сторінку списку замовлень із боргом і відборами](./orders-list-page.md) | ui | T3, T14 | список, борг і відбори на екрані |
| T16 | [Додати перемикачі в рядках списку та вибір колонок](./orders-list-actions.md) | ui | T12, T13, T15 | перемикачі й колонки працюють |
| T17 | [Зробити форму нового замовлення з розрахунком](./order-form-new.md) | ui | T3, T5, T10, T11 | нове замовлення з розрахунком зберігається |
| T18 | [Додати вибір партій і діалог повтору ТТН](./order-form-parts.md) | ui | T9, T17 | партії вибираються, AC-07 сходиться |
| T19 | [Зробити сторінку наявного замовлення з діями](./order-page-existing.md) | ui | T12, T13, T18 | усі режими замовлення працюють |
| T20 | [Перевірити одночасне списання та швидкодію](./nfr-checks.md) | tests | T4, T5, T8, T16, T19 | NFR перевірені й заміряні |

## Risks / Hard rules

- Залишок ніколи не від'ємний; зміни залишку лише через `inventory` в одній транзакції (spec §6, sad §11).
- Застосунок і база доступні лише з `127.0.0.1` (spec AC-25).
- Перегляд безпеки (spec §6.1: Required) провести **до** внесення справжніх даних клієнтів (sad §11); окремої задачі на код тут немає.
- Строк 2027-01-01; запасний варіант — таблиця.
