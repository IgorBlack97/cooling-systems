---
id: T12
title: "Реалізувати вхід, серверні сесії, блокування за логіном і створення акаунтів"
layer: "app"
deps: ["T1", "T3", "T4"]
blocks: ["T26"]
acs: ["AC-01", "AC-02", "AC-03", "AC-04"]
files_hint: ["src/modules/auth/app/login.ts", "src/modules/auth/app/session.ts", "src/modules/auth/app/accounts.ts", "src/modules/auth/app/index.ts", "src/modules/auth/infra/accounts-repo.ts", "src/modules/auth/infra/sessions-repo.ts", "src/modules/auth/infra/failures-repo.ts", "src/cli/accounts.ts"]
owner: "Igor Black"
estimate: "L"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T12 — Реалізувати вхід, серверні сесії, блокування за логіном і створення акаунтів

## Place in the sequence

- **Blocked by:** T1 — Налаштувати спільну основу БД: FK, UnitOfWork, UUIDv7, цілочисельне округлення, T3 — Захистити контейнер і додати запуск міграцій та CLI-команд при старті, T4 — Перенести міграцію 01 (акаунти, сесії, невдалі входи) у живий каталог і описати схему Drizzle · **Blocks:** T26 — Збудувати екран входу SCR-01, захист усіх сторінок і дій та /healthz · **Wave:** 4, стартує після завершення T1, T3, T4 (найдовший ланцюг до цієї задачі).
- **Lane:** ділить файли з T3 (`src/cli/accounts.ts`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> **As a** Користувач
> **I want** входити у власний акаунт
> **So that** я бачу дані системи, а Стороння особа їх не бачить
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає модуль `auth` повністю: scrypt-пароль, сесію в базі, блокування 10 невдач за 15 хвилин і команду створення двох акаунтів.

## Inlined context

**Рішення ADR (auth):**

> **Chosen:** варіант 1. Таблиці `accounts` і `sessions` належать модулю `auth`.
>
> - **Пароль:** scrypt (`node:crypto`), параметри зберігаються разом із хешем; порівняння постійного часу.
> - **Сесія:** 32 випадкові байти, у cookie з префіксом `__Host-`, `httpOnly`, `Secure`, `SameSite=Lax`; у базі лише SHA-256 від токена; термін 30 днів від останньої активності (значення за замовчуванням, змінюється константою); кнопка «Вийти» й зміна пароля відкликають сесії акаунта.
> - **Блокування:** лічильник невдалих спроб веде за нормалізованим логіном, незалежно від того, чи існує акаунт; 10 невдач у ковзному вікні 15 хвилин дають блок на 15 хвилин; для невідомого логіна виконується фіктивна перевірка хеша, відповідь однакова; записи старші за вікно прибираються.
> - **Перевірка сесії:** на кожній сторінці й у кожній Server Action (`requireSession()`), а перехоплювач запитів Next.js лише додатковий шар, не єдиний.
> - **Акаунти:** два акаунти створює Власник скриптом під час розгортання; пароль змінює лише Власник у налаштуваннях (це операція, яку виконує Власник, а не окрема роль: обидва акаунти мають однакові права на дані); самостійного відновлення немає (дефолт spec §8, підтверджений на design).
>
> — `ADR-0003 §Decision outcome, verbatim` · full text: [ADR-0003](../adr/0003-authenticate-with-scrypt-passwords-and-database-sessions.md)

> ```text
>     User->>cf: відкриває застосунок
>     alt пошти немає серед дозволених в Access
>         cf-->>User: вхід Access, застосунок не відповідає
>     else пошта дозволена
>         cf->>web: пропускає запит
>         User->>web: вводить логін і пароль
>         web->>auth: вхід
>         auth->>db: читає лічильник невдалих спроб за логіном
>         alt вхід заблоковано
>             auth-->>web: відмова із заблокованим входом на 15 хвилин
>             web-->>User: вхід заблоковано, однаково для будь-якого логіна
>         else пароль неправильний або логін невідомий
>             auth->>auth: виконує фіктивну перевірку хеша
>             auth->>db: збільшує лічильник невдалих спроб
>             auth-->>web: загальна відмова
>             web-->>User: відмова без підказки, що саме невірне
>         else дані правильні
>             auth->>db: створює сесію й зберігає хеш токена
>             auth-->>web: сесія
>             web-->>User: панель керування
>         end
>     end
> ```
>
> — `sad.md §6 Runtime view, Critical flow 3, abridged` · full text: [sad.md](../sad.md)

>   - Перебір пароля: 10 невдалих спроб за 15 хвилин на акаунт блокують вхід на 15 хвилин.
>
> …
>
>   - Стороння особа з інтернету відкриває сторінки з даними: система не показує даних і не розкриває існування акаунта.
>
> — `spec.md §6.1 Security / privacy, Abuse cases, abridged` · full text: [spec.md](../spec.md)

**Hard rule (автентифікація):**

> | Concept | Convention | Where defined |
> |---|---|---|
> | Authentication | scrypt-пароль, серверна сесія з хешем токена в базі, блокування за логіном, `requireSession()` на кожній сторінці й дії; права на дані в обох акаунтів однакові; зміна пароля й створення акаунтів лишається операцією Власника, а не окремою роллю | ADR-0003 |
>
> — `sad.md §8 Crosscutting concepts, abridged` · full text: [sad.md](../sad.md)

> **Примітка:** блок = ≥ 10 невдач у вікні 15 хв; окремої колонки `blocked_until` немає, `domain` виводить блок із рядків (див. TBD-4).
>
> …
>
> - **TBD-4:** блокування входу виводиться з рядків `login_failures` (≥ 10 за 15 хв), тож блок триває, доки найстарша з останніх 10 невдач не вийде з вікна (≤ 15 хв). Якщо потрібен рівно 15-хвилинний блок від десятої невдачі, додається `login_locks(login, blocked_until)`.
>
> — `data-model.md §Entities, login_failures і Findings, TBD-4, verbatim` · full text: [data-model.md](../data-model.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

Читає й пише (таблиці створені в T4, лише читання схеми):

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `login` | TEXT | NOT NULL, UNIQUE | нормалізований (нижній регістр, без пробілів по краях) застосунком |
> | `password_hash` | TEXT | NOT NULL | scrypt; параметри зберігаються разом із хешем (ADR-0003) |
>
> — `data-model.md §Entities, accounts, abridged` · full text: [data-model.md](../data-model.md)

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `account_id` | TEXT | NOT NULL, FK → `accounts(id)` ON DELETE CASCADE | |
> | `token_hash` | TEXT | NOT NULL, UNIQUE | SHA-256 від токена; сам токен не зберігається |
> | `last_active_at` | TEXT | NOT NULL | термін 30 днів від останньої активності (ADR-0003) |
>
> — `data-model.md §Entities, sessions, abridged` · full text: [data-model.md](../data-model.md)

> | Column | Type | Constraints | Notes |
> |---|---|---|---|
> | `id` | TEXT | PK, UUIDv7 | |
> | `login` | TEXT | NOT NULL | нормалізований логін, **без FK**: рахується й для неіснуючих логінів (AC-03, не розкриває наявність акаунта) |
> | `failed_at` | TEXT | NOT NULL | |
>
> — `data-model.md §Entities, login_failures, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)).

Публічний `app` модуля `auth` (`src/modules/auth/app/index.ts`; для T26):

- `login({ login, password }): Promise<{ token: string }>` — коди: `auth.invalid_credentials` (однакова для невідомого логіна й неправильного пароля), `auth.locked` (блок, однаково для будь-якого логіна).
- `getSession(token): Promise<{ accountId: string } | null>` — оновлює `last_active_at`, термін 30 днів; без ролі (AC-04).
- `logout(token)`; `createAccount({ login, password })`; `changePassword(accountId, newPassword)` — відкликає всі сесії акаунта.
- Хешування й порівняння паролів виконуються поза транзакцією (ADR-0008).

## Acceptance criteria

### AC-01 — happy path

> **Given** Власник або Батько має власний акаунт
> **When** він входить з правильними даними
> **Then** система показує йому панель керування й усі розділи з даними
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-02 — authorization

> **Given** Стороння особа не має акаунта
> **When** вона намагається відкрити будь-яку сторінку з даними складу, замовлень чи виплат
> **Then** система не показує жодних даних, пропонує лише вхід і не розкриває, чи існує такий запис
>
> — `spec.md §5, AC-02, verbatim` · full text: [spec.md](../spec.md)

### AC-03 — error

> **Given** Користувач вводить неправильний пароль
> **When** він робить 10 невдалих спроб входу протягом 15 хвилин
> **Then** система відмовляє без підказки, що саме невірне, і блокує вхід у цей акаунт на 15 хвилин
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-04 — domain invariant

> **Given** у системі рівно два акаунти: Власника й Батька
> **When** кожен із них виконує будь-яку дію, зокрема створює замовлення чи відмічає виплату
> **Then** система дозволяє однаково обом, бо рівнів прав доступу немає
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Репозиторії `accounts`, `sessions`, `login_failures` (прості Drizzle-запити, приймають `db`) — `src/modules/auth/infra/*.ts`.
- [ ] Хеш пароля scrypt (`node:crypto`) із параметрами в рядку хеша, порівняння постійного часу — `src/modules/auth/app/login.ts`.
- [ ] `login`: рахує невдачі за нормалізованим логіном у вікні 15 хв (≥ 10 → блок), для невідомого логіна виконує фіктивну перевірку хеша, записує невдачу, на успіху створює сесію й повертає токен (SHA-256 від токена в базі) (AC-01, AC-03) — `login.ts`.
- [ ] `getSession`/`logout`/`changePassword`; прибирання записів старших за вікно — `session.ts`, `accounts.ts`.
- [ ] Команда `src/cli/accounts.ts`: `create <login>` читає пароль із TTY/stdin (не з аргументів, не в лог); використовує механізм CLI з T3 — `src/cli/accounts.ts`.
- [ ] Інтеграційні тести AC-01…AC-04: однакова відмова й однаковий час для відомого/невідомого логіна (фіктивний хеш), блок рівно після 10-ї невдачі, обидва акаунти виконують ті самі дії — `tests/auth.test.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| Невідомий логін | Та сама відповідь і те саме повідомлення, що й для неправильного пароля; невдача все одно записується (рядок без FK). |
| Вхід заблоковано, пароль правильний | `auth.locked`: блок діє навіть для правильного пароля, повідомлення однакове для будь-якого логіна. |
| Чужий не може заблокувати Батька | Лічильник ведеться за логіном; сторонній без доступу з Access взагалі не дійде до форми (ADR-0002), але тест перевіряє незалежність акаунтів. |
| Сесія старша за 30 днів без активності | `getSession` повертає `null`, дані не показуються (AC-02). |
| Токен у логах | Не логується ніколи, у базі лише SHA-256 (ADR-0003). |
| Зміна пароля | Усі сесії акаунта відкликаються; механізм відновлення пароля не реалізується (spec §8, дефолт). |

## Definition of Done

- [ ] Інтеграційні тести `tests/auth.test.ts` проходять на тимчасовому SQLite.
- [ ] У коді немає порівняння пароля через `===` і немає пароля в логах (`grep`).
- [ ] `npm run lint` чисто.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
