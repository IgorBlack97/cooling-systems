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
| T39 | Виправити баланс виплат: `given` не зменшується, `unmarkGiven` перевіряє стан | app | Igor Black | S | T15 | done | COMMIT |
| T40 | Показати на екрані виплат різницю due≠given і дії «довіддати» та «зняти відмітку»; попередження «100 грн» з domain | ui | Igor Black | M | T39 | done | COMMIT |
| T41 | Заморозити гроші перенесених замовлень при редагуванні та заборонити зміну їхньої суми | app | Igor Black | M | T18 | done | COMMIT |
| T42 | Перевіряти активність довідника лише при зміні посилання; виключити архівовані зі «Закінчується» | app | Igor Black | M | T16, T14 | done | COMMIT |
| T43 | Блокування входу на 15 хвилин від десятої невдачі й резервування спроби до хешування | app | Igor Black | M | T12 | done | COMMIT |
| T44 | Довести імпорт до справжньої таблиці: рішення «пропустити», рядки без назви, попередження про коефіцієнт | app | Igor Black | L | T22, T23 | done | COMMIT |
| T45 | Виправити розрахунок у формі замовлення: ручний вибір, нестача, помилки preview, preview редагування | ui | Igor Black | M | T30, T32 | done | COMMIT |
| T46 | Підсилити тести: e2e AC-71/54/68/55, перевірка «віддано» що може впасти, охоронець Server Actions | tests | Igor Black | M | T39, T40, T45 | done | COMMIT |
| T47 | Закрити витік приватних файлів: .gitignore, .dockerignore, резервна копія з WAL | infra | Igor Black | S | T38 | done | COMMIT |
| T48 | Додати заголовки безпеки й прибрати X-Powered-By | infra | Igor Black | S | T26 | done | COMMIT |
| T49 | Сесії й пароль: logout відкликає всі сесії, cookie продовжується й видаляється з Secure, CLI зміни пароля, ліміт двох акаунтів | app | Igor Black | M | T12, T26 | done | COMMIT |
| T50 | Прибрати розбіжності: AC-64 про пресет, цілі picks у planAllocation, одна функція вартості друку | app | Igor Black | S | T7, T17 | done | COMMIT |
| T51 | Рахувати залишок виплати в domain і показувати «віддано X, лишилось Y»; панель скасування за givenKop | ui | Igor Black | S | T40 | done | COMMIT |
| T52 | Знімати «віддано» лише в межах останньої відмітки (закрити TBD-5) | app | Igor Black | M | T51 | done | COMMIT |
| T53 | Preview і поля редагування перенесеного замовлення показують збережені гроші | ui | Igor Black | S | T41, T45 | todo | SELECT |
| T54 | Показувати помилку preview замість «0,00 ₴» у формі замовлення | ui | Igor Black | S | T53 | todo | SELECT |
| T55 | Форми редагування пропонують лише активні записи плюс поточний | ui | Igor Black | S | T42 | todo | SELECT |
| T56 | Довести імпорт: валідація рішень, список пропущених, блок у pending, рішення для партій, шум у коефіцієнті | app | Igor Black | L | T44 | todo | SELECT |
| T57 | Вхід: не блокувати після 9 невдач + успіху, чистити прострочені блоки, не пережити зміну пароля | app | Igor Black | M | T43, T49 | todo | SELECT |
| T58 | Бекап поза репозиторієм і ignore для *.db | infra | Igor Black | S | T47 | todo | SELECT |
| T59 | Закрити залишок слабких тестів: e2e AC-54 і AC-68, перевірка в AC-11, guard Server Actions, чесні назви | tests | Igor Black | M | T51, T52, T53, T54, T55 | todo | SELECT |
| T60 | Узгодити документи з поведінкою: orders.title, login_locks, AC-64, AC-67, пароль, ліміт акаунтів, «Віддати решту» | docs | Igor Black | M | T52, T53, T56, T57 | todo | SELECT |

**Total:** 60 tasks (T39–T50 — follow-up з review-2026-12-25, T51–T60 — з review-2026-12-25-r2), ~19.75 person-days для T1–T38 (S = 0,25 дня, M = 0,5, L = 1).
