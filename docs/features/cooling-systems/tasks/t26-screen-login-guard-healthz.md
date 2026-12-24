---
id: T26
title: "Збудувати екран входу SCR-01, захист усіх сторінок і дій та /healthz"
layer: "ui"
deps: ["T12", "T24"]
blocks: ["T27", "T28", "T29", "T30", "T31", "T33", "T34", "T35", "T38"]
acs: ["AC-01", "AC-02", "AC-03"]
files_hint: ["src/app/login/page.tsx", "src/app/login/actions.ts", "src/app/_lib/session.ts", "src/app/(app)/layout.tsx", "src/app/(app)/logout/actions.ts", "src/proxy.ts", "src/app/healthz/route.ts", "src/app/page.tsx", "tests/e2e/smoke.spec.ts", "tests/e2e/login.spec.ts"]
owner: "Igor Black"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T26 — Збудувати екран входу SCR-01, захист усіх сторінок і дій та /healthz

## Place in the sequence

- **Blocked by:** T12 — Реалізувати вхід, серверні сесії, блокування за логіном і створення акаунтів, T24 — Підключити Tailwind CSS і створити оболонку AppShell та примітиви форм · **Blocks:** T27 — Збудувати панель керування SCR-02, T28 — Збудувати екрани складу SCR-03 і партії SCR-04, T29 — Збудувати список замовлень SCR-05 з пошуком за ТТН, T30 — Збудувати форму замовлення SCR-06 із BatchPicker і живим розрахунком, T31 — Збудувати картку замовлення SCR-07: статуси оплати й доставки, перенесені, скасовані, збиток, T33 — Збудувати екран виплат SCR-08: баланс Батька, віддано/не віддано, очікувані, коригування, борг, T34 — Збудувати екран налаштувань SCR-09: коефіцієнт податку й ціна грама, T35 — Збудувати екрани довідників SCR-10 і запису довідника SCR-11, T38 — Описати розгортання: compose із cloudflared, чекліст Cloudflare Access, створення акаунтів, перевірка доступності · **Wave:** 5, стартує після завершення T12, T24 (найдовший ланцюг до цієї задачі).
- **Lane:** own lane (спільних файлів з іншими задачами немає).

## Why (user story)

> **As a** Користувач
> **I want** входити у власний акаунт
> **So that** я бачу дані системи, а Стороння особа їх не бачить
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає екран входу й єдину точку перевірки сесії для всіх сторінок і Server Actions, а також адресу перевірки доступності.

## Inlined context

**Рішення ADR (Server Actions і сесія в кожній дії):**

> **Chosen:** варіант 1. `target_surfaces: [web-frontend]`. Сторінки є серверними компонентами й читають дані через `app` шар модулів; інтерактивні частини (насамперед SCR-06) є клієнтськими компонентами, що викликають Server Actions. Server Actions є звичайними HTTP POST на сервер, тому **кожна дія сама перевіряє сесію (ADR-0003) і викликає `app` модуля, який валідує вхідні дані**, а не покладається на закритість сторінок. Публічного JSON-API немає; за потреби його можна додати пізніше як тонкі Route Handlers над тими самими use case-ами. Варіант 2 дає надто незручну форму комплектації на телефоні, варіант 3 збільшує поверхню атаки без заявлених клієнтів.
>
> — `ADR-0001 §Decision outcome, verbatim` · full text: [ADR-0001](../adr/0001-render-ui-on-the-server-with-client-islands-and-server-actions.md)

**Рішення ADR (/healthz поза Access):**

> **Chosen:** варіант 1. Перед застосунком стоять і тунель, і Cloudflare Access із політикою «дозволено лише дві пошти Власника й Батька». Застосунок **не довіряє** заголовкам Cloudflare як ідентичності: його власний вхід лишається єдиним джерелом правди, Access є додатковою брамою (defence in depth). Єдиний виняток із політики Access — адреса `/healthz` для зовнішньої перевірки доступності (spec §6 NFR «Доступність»), яка повертає лише «ok» і стан підключення до бази, без даних.
>
> — `ADR-0002 §Decision outcome, verbatim` · full text: [ADR-0002](../adr/0002-put-cloudflare-tunnel-and-access-in-front-of-the-app.md)

> ```text
>     User->>web: відкриває сторінку чи надсилає форму
>     web->>auth: перевірити сесію
>     auth->>db: читає сесію за хешем токена
>     db-->>auth: сесія або порожньо
>     alt чинної сесії немає
>         auth-->>web: відмова
>         web-->>User: перенаправлення на вхід, жодних даних і підказок про акаунт
>     else сесія чинна
>         auth-->>web: користувач, без ролі
>         web->>app: викликати сценарій модуля
>         app->>app: перевіряє вхід на межі app
>         app-->>web: результат
>         web-->>User: сторінка чи результат дії
> ```
>
> — `sad.md §6 Runtime view, Cross-cutting: сесія, abridged` · full text: [sad.md](../sad.md)

> ```text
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
> — `sad.md §6 Runtime view, Critical flow 3, вхід, abridged` · full text: [sad.md](../sad.md)

**SCR-01 — стани, які треба збудувати:**

> | State | Trigger / condition | Components | Source-ref |
> |---|---|---|---|
> | default | відкриття застосунку або будь-якої адреси без сесії (AC-02) | TextField (логін), TextField (пароль), Button | W-01 |
> | loading | форму надіслано | Button (pending) | W-01 |
> | error | неправильні дані: загальна відмова без підказки, що саме невірне (AC-03) | Alert, TextField | W-01 |
> | blocked | 10 невдач за 15 хв: «Вхід заблоковано на 15 хвилин», текст однаковий для будь-якого логіна (AC-03, sad flow 3) | Alert | W-01 |
> | empty | N/A: екран без списків | | |
> | success | N/A: успіх перенаправляє на SCR-02, власного стану немає (AC-01) | | |
>
> — `screens.md §Screens, SCR-01, states, verbatim` · full text: [screens.md](../screens.md)

> ```text
> W-01  (360 px: у стовпчик; 1 280 px: та сама картка по центру)
> +--------------------------------+
> |        cooling-systems         |
> | [Alert: Невірний логін або     |
> |  пароль]  (error / blocked)    |
> | Логін    [__________________]  |
> | Пароль   [__________________]  |
> | [          Увійти           ]  |
> +--------------------------------+
> ```
>
> — `screens.md §Screens, SCR-01, wireframe W-01, verbatim` · full text: [screens.md](../screens.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)). (`/healthz` — єдина проста адреса без Access, [api-sync-report.md](../contracts/api-sync-report.md); окремого контракту не потребує.)

- Server Action `loginAction({ login, password })` → `auth.login` → cookie `__Host-` (`httpOnly`, `Secure`, `SameSite=Lax`, `Path=/`) → перенаправлення на `/`; помилки `auth.invalid_credentials` / `auth.locked` показуються однаково для будь-якого логіна.
- `requireSession(): Promise<{ accountId: string }>` у `src/app/_lib/session.ts` — читає cookie, викликає `auth.getSession`, без сесії перенаправляє на `/login`; його викликає група `(app)/layout.tsx` і кожна Server Action.
- `GET /healthz` → `200 ok` + стан підключення до бази; без даних.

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

## Checklist

- [ ] `requireSession()` і cookie-хелпери — `src/app/_lib/session.ts`.
- [ ] Сторінка `/login` (SCR-01) і `loginAction`: стани default, loading (pending), error, blocked; повідомлення з `AppError.message` — `src/app/login/`.
- [ ] Група маршрутів `src/app/(app)/` з `layout.tsx`, що викликає `requireSession()` і малює `AppShell`; `logoutAction` — `src/app/(app)/`.
- [ ] `src/proxy.ts` (перехоплювач запитів Next.js 16, лише додатковий шар; без сесійного cookie перенаправляє на `/login`; `/healthz` і `/login` виняток) — `src/proxy.ts`.
- [ ] `GET /healthz` — `src/app/healthz/route.ts`.
- [ ] Прибрати заглушку `src/app/page.tsx` (панель з'явиться в T27 як `(app)/page.tsx`) і оновити `tests/e2e/smoke.spec.ts`: без сесії кореневий шлях веде на `/login` — `src/app/page.tsx`, `tests/e2e/smoke.spec.ts`.
- [ ] e2e `tests/e2e/login.spec.ts`: AC-01 (вхід → панель), AC-02 (адреса даних без сесії → вхід, жодних даних), AC-03 (10 невдач → блок, однаковий текст).

## Edge cases

| Case | Behaviour |
|---|---|
| Стороння особа відкриває `/orders` | Перенаправлення на `/login`, у відповіді немає даних і підказки про акаунт (AC-02). |
| Server Action викликана без cookie (прямий POST) | `requireSession()` відмовляє: перевірка живе в самій дії, а не лише в закритій сторінці (ADR-0001). |
| Заблокований акаунт, правильний пароль | Те саме повідомлення про блок 15 хвилин (AC-03). |
| `/healthz` при недоступній базі | Не `200`: повертає помилку стану бази, але без даних і деталей помилки. |
| cookie без `Secure` у production | Заборонено: `__Host-` вимагає `Secure`, `Path=/` і відсутності `Domain`. |

## Definition of Done

- [ ] e2e `login.spec.ts` проходить на 360 px і 1 280 px.
- [ ] У кожній сторінці `(app)` і кожній Server Action є виклик `requireSession()` (перевірка `grep`).
- [ ] `npm run build`, `npm run lint` чисті.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
