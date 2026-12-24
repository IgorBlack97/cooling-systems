---
id: T1
title: "Налаштувати спільну основу БД: FK, UnitOfWork, UUIDv7, цілочисельне округлення"
layer: "infra"
deps: []
blocks: ["T4", "T9", "T12", "T13", "T14", "T15", "T16"]
acs: []
files_hint: ["src/shared/db/client.ts", "src/shared/db/unit-of-work.ts", "src/shared/ids.ts", "src/shared/money.ts", "src/shared/errors.ts", "tests/helpers/test-db.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T1 — Налаштувати спільну основу БД: FK, UnitOfWork, UUIDv7, цілочисельне округлення

## Place in the sequence

- **Blocked by:** — · **Blocks:** T4 — Перенести міграцію 01 (акаунти, сесії, невдалі входи) у живий каталог і описати схему Drizzle, T9 — Реалізувати в domain замовлень розрахунок друку, собівартості, прибутку й виплати та валідацію сум, T12 — Реалізувати вхід, серверні сесії, блокування за логіном і створення акаунтів, T13 — Реалізувати сценарії складу: партії, залишки, пропозиція FIFO, розподіл і звільнення компонентів, T14 — Реалізувати сценарії довідників складу: компоненти, магазини, пресети, поріг, T15 — Реалізувати сценарії виплат: створення й синхронізація належного, відмітка «віддано», баланс Батька, T16 — Реалізувати читання замовлень, налаштування (коефіцієнт, ціна грама) і джерела замовлень · **Wave:** 1, перша хвиля: немає залежностей.
- **Lane:** own lane (спільних файлів з іншими задачами немає).

## Why (user story)

> Склад компонентів за партіями й собівартість замовлення ведуться системою самі: створення замовлення зменшує залишки та фіксує собівартість за FIFO без ручних розрахунків.
>
> — `spec.md §2, Goal 1, verbatim` · full text: [spec.md](../spec.md)

Ця задача не має власної історії користувача: вона дає спільні примітиви (транзакція, ідентифікатори, округлення), на яких стоять усі сценарії зі складом і грошима.

## Inlined context

**Відомий дефект каркаса:**

> - **Finding F-1 (код):** `src/shared/db/client.ts` вмикає лише `journal_mode = WAL`; без `pragma("foreign_keys = ON")` усі FK цієї моделі в SQLite не діють. Це змінюється в коді, не в міграції: додати в задачу `layer: infra` (scaffold/implement).
>
> — `data-model.md §Findings, F-1, verbatim` · full text: [data-model.md](../data-model.md)

**Рішення ADR (транзакція між модулями):**

> **Chosen:** варіант 1. Тип `UnitOfWork` живе в `src/shared/db` і приховує драйвер. Сценарій у `orders` відкриває транзакцію як `BEGIN IMMEDIATE` (одразу бере блокування на запис) і викликає `inventory.app.*(uow, …)` та `payouts.app.*(uow, …)`; репозиторії в `infra` приймають `uow`. Напрямок залежностей один: `orders` → `inventory`, `orders` → `payouts`; `payouts` не імпортує `orders`, а отримує факти (сума виплати, оплачено, скасовано). Усередині транзакції все синхронне: тривалі й асинхронні дії (хешування пароля, мережа) виконуються поза нею. Помилка `AppError` скасовує всю транзакцію. Варіант 2 розмиває межу «правила складу ≠ правила виплат», яку закладено на каркасі (ADR проєкту 0002).
>
> — `ADR-0008 §Decision outcome, verbatim` · full text: [ADR-0008](../adr/0008-share-one-transaction-across-modules-through-a-unit-of-work.md)

**Hard rule (гроші):**

> округлення «половина вгору» виконується цілочисельною арифметикою (`⌊(a·b + d/2) / d⌋` для невід'ємних), без бібліотек і чисел із плаваючою комою
>
> — `ADR-0005 §Decision outcome, rounding, abridged` · full text: [ADR-0005](../adr/0005-store-order-money-as-snapshots-recalculated-in-the-domain.md)

**Чому UUIDv7 має бути монотонним:**

> Порядок FIFO: `purchase_date`, далі ідентифікатор UUIDv7 (він впорядкований за часом, тож «внесена раніше» відповідає йому).
>
> — `ADR-0004 §Decision outcome, FIFO order, abridged` · full text: [ADR-0004](../adr/0004-derive-batch-remaining-from-allocation-rows.md)

**Наскрізні правила:**

> | Concept | Convention | Where defined |
> |---|---|---|
> | Errors | один тип `AppError` із `code` і `message`; помилка валідації несе поле й повідомлення українською, форма показує її біля поля; будь-яка помилка в сценарії скасовує транзакцію | `CLAUDE.md`, ADR-0008 |
> | Identifiers | ідентифікатори UUIDv7 генерує застосунок; номер замовлення окреме ціле поле = найбільший виданий + 1 усередині транзакції створення, замовлення не видаляються, номер не повторюється | `CLAUDE.md`, `CONTEXT.md` |
> | Money | цілі копійки, рівна половина копійки вгору, вага друку в десятих грама, коефіцієнт у сотих; усе рахує `domain` | ADR-0005 |
> | Transactions | один сценарій = одна транзакція `BEGIN IMMEDIATE`, що передається через `app` модулів | ADR-0008 |
>
> — `sad.md §8 Crosscutting concepts, abridged` · full text: [sad.md](../sad.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes. (Змінюється лише з'єднання з SQLite: `PRAGMA foreign_keys = ON`; міграцій немає.)

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Публічні примітиви `src/shared` (фіксує ця задача; їх імпортують усі модулі):

- `createDb(file)` — вмикає `journal_mode = WAL` і `foreign_keys = ON`.
- `runInTransaction(db, fn: (uow: UnitOfWork) => T): T` — `BEGIN IMMEDIATE`; будь-який виняток (зокрема `AppError`) скасовує транзакцію й пробрасується.
- `uuidv7(): string` — монотонний у межах процесу (однакова мілісекунда дає зростаючий результат).
- `divRoundHalfUp(a: number, b: number): number` — для невід'ємних цілих; кидає `AppError("money.negative_operand", …)` для від'ємних.
- `validationError(field: string, message: string): AppError` — код `validation.<field>` (ADR-0008/sad §8: помилка валідації несе поле).

## Acceptance criteria

**Критерій приймання — NFR зі spec §6 (AC зі spec §5 для цієї задачі немає):**

> | Aspect | Target | Measurement |
> |---|---|---|
> | Точність грошей | 0 розбіжностей: усі суми цілі копійки (рівна половина копійки округлюється вгору); для кожної партії закуплено = списано + залишок | автотест у CI |
>
> — `spec.md §6, NFR table, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Додати `pragma("foreign_keys = ON")` у `createDb` — `src/shared/db/client.ts`; тест: вставка рядка з неіснуючим FK падає.
- [ ] Створити тип `UnitOfWork` (непрозорий, ховає драйвер) і `runInTransaction` на `BEGIN IMMEDIATE` — `src/shared/db/unit-of-work.ts`.
- [ ] Створити `uuidv7()` без залежностей, монотонний у межах мілісекунди — `src/shared/ids.ts`.
- [ ] Створити `divRoundHalfUp` (лише цілі невід'ємні операнди, `⌊(a + b/2) / b⌋` без `Math.round`) — `src/shared/money.ts`.
- [ ] Додати `validationError(field, message)` до `AppError` без зміни сигнатури конструктора — `src/shared/errors.ts`.
- [ ] Створити фабрику тимчасової БД `makeTestDb()` для Vitest (застосовує `migrations/`) — `tests/helpers/test-db.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| Дві `uuidv7()` у ту саму мілісекунду | Другий ідентифікатор лексикографічно більший за перший (порядок FIFO не ламається). |
| Виняток усередині `runInTransaction` | Транзакція скасована, жодного частково записаного рядка, виняток дійшов до викликача. |
| `divRoundHalfUp(5, 2)` і `divRoundHalfUp(7, 2)` | Дають 3 і 4 (рівна половина вгору). |
| Від'ємний операнд | `AppError` з кодом `money.negative_operand`, а не мовчазне округлення. |

## Definition of Done

- [ ] Юніт-тести всіх п'яти примітивів проходять.
- [ ] Тест `migrations.test.ts` досі проходить (FK увімкнені, `0000_init` ідемпотентна).
- [ ] кожне Hard Rule, процитоване вище, досі виконується
- [ ] `npm run lint` і `npx tsc --noEmit` чисті
