# Tracker — cooling-crm

> Status of every task in the epic. `implement` updates **Status** and **Step** after every
> subagent it runs (and commits them with the task), so this table shows where the run is right now.
> Status: `todo` · `in_progress` · `blocked` · `review` · `done`.
> Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT` (`—` before the task starts).
> A `blocked` row carries its reason in Step, e.g. `GATE — lint red after 3 retries`.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | Перенести staged-міграції в db/migrations | migration | Igor Black | S | — | done | COMMIT |
| T2 | Додати грошові функції та обгортку транзакції в shared | infra | Igor Black | S | — | done | COMMIT |
| T3 | Додати спільні UI-компоненти, навігацію та екран несправності | ui | Igor Black | M | — | done | COMMIT |
| T4 | Відхиляти запити з чужим заголовком Host | wiring | Igor Black | S | — | done | COMMIT |
| T5 | Реалізувати модуль налаштувань і сторінку /settings | app | Igor Black | M | T1, T2, T3 | done | COMMIT |
| T6 | Написати доменні правила партій | domain | Igor Black | S | T2 | done | COMMIT |
| T7 | Реалізувати SQL і серверні дії партій | app | Igor Black | M | T1, T2, T6 | done | COMMIT |
| T8 | Зробити сторінку складу та діалоги партії | ui | Igor Black | M | T3, T7 | done | COMMIT |
| T9 | Додати взяття та повернення запчастин замовлення | infra | Igor Black | M | T7 | done | COMMIT |
| T10 | Написати формулу замовлення, перевірку полів і правила станів | domain | Igor Black | M | T2 | done | COMMIT |
| T11 | Реалізувати створення замовлення та перевірку повтору ТТН | app | Igor Black | M | T9, T10 | done | COMMIT |
| T12 | Реалізувати зміну замовлення та його стану | app | Igor Black | M | T11 | done | COMMIT |
| T13 | Реалізувати скасування, видалення та позначку виплати | app | Igor Black | M | T11 | done | COMMIT |
| T14 | Написати запити списку, боргу та пошуку | infra | Igor Black | S | T1, T10 | done | COMMIT |
| T15 | Зробити сторінку списку замовлень із боргом і відборами | ui | Igor Black | M | T3, T14 | done | COMMIT |
| T16 | Додати перемикачі в рядках списку та вибір колонок | ui | Igor Black | S | T12, T13, T15 | done | COMMIT |
| T17 | Зробити форму нового замовлення з розрахунком | ui | Igor Black | M | T3, T5, T10, T11 | done | COMMIT |
| T18 | Додати вибір партій і діалог повтору ТТН | ui | Igor Black | M | T9, T17 | done | COMMIT |
| T19 | Зробити сторінку наявного замовлення з діями | ui | Igor Black | M | T12, T13, T18 | done | COMMIT |
| T20 | Перевірити одночасне списання та швидкодію | tests | Igor Black | M | T4, T5, T8, T16, T19 | done | COMMIT |
| T21 | Додати браузерні тести та сценарії з test-plan | test | Igor Black | S | — | done | COMMIT |
| T22 | Не скидати виправлений залишок без зміни кількості | app | Igor Black | S | — | done | COMMIT |
| T23 | Відмовляти в зайвих десяткових знаках і завеликій кількості комплектів | domain | Igor Black | S | — | done | COMMIT |
| T24 | Виправити поведінку форми замовлення | ui | Igor Black | S | T21 | done | COMMIT |
| T25 | Виправити фільтри, видалене замовлення та 404 | ui | Igor Black | S | T21 | done | COMMIT |
| T26 | Посилити перевірки в наявних тестах | test | Igor Black | S | — | done | COMMIT |
| T27 | Доробити та записати перевірки T20 | test | Igor Black | S | T21 | done | COMMIT |
| T28 | Повертати ставку, яку не можна зберегти, коли вмикають «без податку» | domain | Igor Black | S | — | done | COMMIT |
| T29 | Дописати перевірки, обіцяні в test-plan | test | Igor Black | S | — | done | COMMIT |
| T30 | Узгодити документи з виправленнями T21–T29 | docs | Igor Black | S | T28, T29 | done | COMMIT |
| T31 | Перевіряти поля замовлення до повтору ТТН | ui | Igor Black | S | — | done | COMMIT |
| T32 | Дописати три інтеграційні перевірки з test-plan | test | Igor Black | S | — | done | COMMIT |
| T33 | Узгодити екрани, SAD і spec з готовим застосунком | docs | Igor Black | S | T31, T32 | done | COMMIT |

**Total:** 33 tasks: T1–T20 — початковий план (~17 person-days), T21–T33 — виправлення після рев'ю (кожна S).
