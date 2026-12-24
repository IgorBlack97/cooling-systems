# Tracker — cooling-systems

> Status of every task in the epic. `implement` updates **Status** and **Step** after every
> subagent it runs (and commits them with the task), so this table shows where the run is right now.
> Status: `todo` · `in_progress` · `blocked` · `review` · `done`.
> Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT` (`—` before the task starts).
> A `blocked` row carries its reason in Step, e.g. `GATE — lint red after 3 retries`.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | Налаштувати спільну основу БД: FK, UnitOfWork, UUIDv7, цілочисельне округлення | infra | Igor Black | M | — | done | COMMIT |
| T2 | Привести CLAUDE.md і карту архітектури до рішень design | docs | Igor Black | S | — | done | COMMIT |
| T3 | Захистити контейнер і додати запуск міграцій та CLI-команд при старті | wiring | Igor Black | M | T4 | done | COMMIT |
| T4 | Перенести міграцію 01 (акаунти, сесії, невдалі входи) у живий каталог і описати схему Drizzle | migration | Igor Black | S | T1 | done | COMMIT |
| T5 | Перенести міграції 02 (склад) і 03 (замовлення) у живий каталог і описати схему Drizzle | migration | Igor Black | M | T4 | done | COMMIT |
| T6 | Перенести міграції 04 (розподіли) і 05 (виплати) у живий каталог і описати схему Drizzle | migration | Igor Black | S | T5 | done | COMMIT |
| T7 | Реалізувати в domain складу правила партій, залишку й розподілу за FIFO | domain | Igor Black | M | — | done | COMMIT |
| T8 | Реалізувати в domain складу правила довідників: назви, архівування, поріг | domain | Igor Black | S | — | done | COMMIT |
| T9 | Реалізувати в domain замовлень розрахунок друку, собівартості, прибутку й виплати та валідацію сум | domain | Igor Black | M | T1 | done | COMMIT |
| T10 | Реалізувати в domain замовлень стани оплати й доставки, дозволи редагування та номер замовлення | domain | Igor Black | M | — | done | COMMIT |
| T11 | Реалізувати в domain виплат формули due/given, борг і баланс Батька | domain | Igor Black | M | — | done | COMMIT |
| T12 | Реалізувати вхід, серверні сесії, блокування за логіном і створення акаунтів | app | Igor Black | L | T1, T3, T4 | done | COMMIT |
| T13 | Реалізувати сценарії складу: партії, залишки, пропозиція FIFO, розподіл і звільнення компонентів | app | Igor Black | L | T1, T6, T7 | done | COMMIT |
| T14 | Реалізувати сценарії довідників складу: компоненти, магазини, пресети, поріг | app | Igor Black | M | T1, T5, T8 | done | COMMIT |
| T15 | Реалізувати сценарії виплат: створення й синхронізація належного, відмітка «віддано», баланс Батька | app | Igor Black | M | T1, T6, T11 | done | COMMIT |
| T16 | Реалізувати читання замовлень, налаштування (коефіцієнт, ціна грама) і джерела замовлень | app | Igor Black | M | T1, T9, T13 | done | COMMIT |
| T17 | Реалізувати створення замовлення в одній транзакції: розподіл за FIFO, знімок грошей, виплата, номер | app | Igor Black | L | T9, T10, T13, T15, T16 | done | COMMIT |
| T18 | Реалізувати редагування замовлення: повне до відправлення, часткове після, перерахунок грошей і виплати | app | Igor Black | M | T17 | done | COMMIT |
| T19 | Реалізувати зміну статусів оплати й доставки з синхронізацією виплати | app | Igor Black | M | T17 | done | COMMIT |
| T20 | Реалізувати скасування замовлення в будь-якому стані та облік збитку скасованого | app | Igor Black | M | T17 | done | COMMIT |
| T21 | Реалізувати панель керування: комплекти за пресетами, закінчується, закуплено й продано | app | Igor Black | M | T13, T14, T16 | done | COMMIT |
| T22 | Реалізувати правила зіставлення рядків Excel і звіт перенесення | domain | Igor Black | M | — | done | COMMIT |
| T23 | Реалізувати команду разового перенесення з Excel: пробний прогін, звіт, запис в одній транзакції | app | Igor Black | L | T3, T10, T13, T15, T17, T22 | done | COMMIT |
| T24 | Підключити Tailwind CSS і створити оболонку AppShell та примітиви форм | ui | Igor Black | M | — | done | COMMIT |
| T25 | Створити компоненти відображення: StatusBadge, DataList, Card, StatCard, Money, Skeleton, EmptyState, ConfirmPanel, Tabs | ui | Igor Black | M | T24 | done | COMMIT |
| T26 | Збудувати екран входу SCR-01, захист усіх сторінок і дій та /healthz | ui | Igor Black | M | T12, T24 | done | COMMIT |
| T27 | Збудувати панель керування SCR-02 | ui | Igor Black | M | T21, T25, T26 | done | COMMIT |
| T28 | Збудувати екрани складу SCR-03 і партії SCR-04 | ui | Igor Black | M | T13, T25, T26 | done | COMMIT |
| T29 | Збудувати список замовлень SCR-05 з пошуком за ТТН | ui | Igor Black | S | T16, T25, T26 | done | COMMIT |
| T30 | Збудувати форму замовлення SCR-06 із BatchPicker і живим розрахунком | ui | Igor Black | L | T14, T17, T25, T26 | done | COMMIT |
| T31 | Збудувати картку замовлення SCR-07: статуси оплати й доставки, перенесені, скасовані, збиток | ui | Igor Black | M | T16, T19, T20, T25, T26 | done | COMMIT |
| T32 | Додати до картки SCR-07 редагування (повне й часткове) та скасування з підтвердженням | ui | Igor Black | M | T18, T20, T30, T31 | done | COMMIT |
| T33 | Збудувати екран виплат SCR-08: баланс Батька, віддано/не віддано, очікувані, коригування, борг | ui | Igor Black | M | T15, T16, T25, T26 | done | COMMIT |
| T34 | Збудувати екран налаштувань SCR-09: коефіцієнт податку й ціна грама | ui | Igor Black | S | T16, T25, T26 | done | COMMIT |
| T35 | Збудувати екрани довідників SCR-10 і запису довідника SCR-11 | ui | Igor Black | M | T14, T16, T25, T26 | done | COMMIT |
| T36 | Додати наскрізні тести на двох розмірах екрана й перевірку затримок на тестових обсягах | tests | Igor Black | M | T27, T28, T30, T32, T33, T35 | done | COMMIT |
| T37 | Додати наскрізні перевірки інваріантів складу, грошей і балансу на послідовностях сценаріїв | tests | Igor Black | M | T19, T20, T21, T23 | done | COMMIT |
| T38 | Описати розгортання: compose із cloudflared, чекліст Cloudflare Access, створення акаунтів, перевірка доступності | docs | Igor Black | S | T3, T26 | done | COMMIT |

**Total:** 38 tasks, ~19.75 person-days (S = 0,25 дня, M = 0,5, L = 1).
