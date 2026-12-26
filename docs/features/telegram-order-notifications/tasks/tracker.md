# Tracker — telegram-order-notifications

> Status of every task in the epic. `implement` updates **Status** and **Step** after every
> subagent it runs (and commits them with the task), so this table shows where the run is right now.
> Status: `todo` · `in_progress` · `blocked` · `review` · `done`.
> Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT` (`—` before the task starts).
> A `blocked` row carries its reason in Step, e.g. `GATE — lint red after 3 retries`.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | Перевірити живим тестом редагування карток у справжній групі Telegram | docs | Igor Black | S | — | blocked | SELECT — потрібні бот і тестова група від Власника |
| T2 | Перенести staged-міграції сповіщень у db/migrations | migration | Igor Black | S | — | done | COMMIT |
| T3 | Створити каркас модуля notifications і довести, що збірка приймає запуск відправника | wiring | Igor Black | M | — | done | COMMIT |
| T4 | Скласти текст картки замовлення | domain | Igor Black | S | T3 | done | COMMIT |
| T5 | Вирішувати чистою функцією, яку картку обробляти наступною | domain | Igor Black | M | T4 | done | COMMIT |
| T6 | Додати клієнт Bot API і розбір його відмов | infra | Igor Black | M | — | done | COMMIT |
| T7 | Писати й читати стан карток та відправника | infra | Igor Black | M | T2, T5 | done | COMMIT |
| T8 | Виконувати один крок синхронізації картки | app | Igor Black | M | T3, T6, T7 | done | COMMIT |
| T9 | Запустити цикл відправника з правилами ввімкнення, темпом і загальними збоями | app | Igor Black | M | T8 | done | COMMIT |
| T10 | Показати попередження про картки у списку замовлень | ui | Igor Black | M | T7 | done | COMMIT |
| T11 | Додати налаштування Telegram у застосунок Home Assistant і документацію | wiring | Igor Black | S | T1, T9, T10, T12 | blocked | dep T1 blocked |
| T12 | Перевірити NFR і наскрізні сценарії з підробленим Telegram | tests | Igor Black | M | T9, T10 | done | COMMIT |

**Total:** 12 tasks, ~10 person-days.
