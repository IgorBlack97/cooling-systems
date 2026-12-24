---
id: T3
title: "Захистити контейнер і додати запуск міграцій та CLI-команд при старті"
layer: "wiring"
deps: ["T4"]
blocks: ["T12", "T23", "T38"]
acs: []
files_hint: ["Dockerfile", ".dockerignore", "package.json", "src/cli/migrate.ts", "src/cli/", "docker-entrypoint.sh"]
owner: "Igor Black"
estimate: "M"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T3 — Захистити контейнер і додати запуск міграцій та CLI-команд при старті

## Place in the sequence

- **Blocked by:** T4 — Перенести міграцію 01 (акаунти, сесії, невдалі входи) у живий каталог і описати схему Drizzle · **Blocks:** T12 — Реалізувати вхід, серверні сесії, блокування за логіном і створення акаунтів, T23 — Реалізувати команду разового перенесення з Excel: пробний прогін, звіт, запис в одній транзакції, T38 — Описати розгортання: compose із cloudflared, чекліст Cloudflare Access, створення акаунтів, перевірка доступності · **Wave:** 3, стартує після завершення T4 (найдовший ланцюг до цієї задачі).
- **Lane:** ділить файли з T12 (`src/cli/`); T23 (`src/cli/import.ts`); T24 (`package.json`); T36 (`package.json`) — `implement` серіалізує їх в одну доріжку.

## Why (user story)

> Історія та залишки з Excel переносяться без втрат, а дані двох користувачів захищені від стороннього доступу, так що Excel більше не потрібен. Захист від втрати диска (резервна копія) відкладено, див. §3.
>
> — `spec.md §2, Goal 4, verbatim` · full text: [spec.md](../spec.md)

Контейнер має стартувати без ручних кроків із базою й без прав root, а CLI-команди (міграції, облікові записи, перенесення) мають спільний спосіб запуску в образі.

## Inlined context

**Вимога:**

> **Старт і міграції:** точка входу контейнера застосовує міграції drizzle-kit до запуску сервера; міграції ідемпотентні (повторний запуск безпечний). Облікові записи створює Власник окремою командою під час розгортання (ADR-0003). Перенесення з Excel запускається окремою командою на цьому ж хості (§5).
>
> — `sad.md §7 Deployment view, Старт і міграції, verbatim` · full text: [sad.md](../sad.md)

> | Вузол | Що там | Примітки |
> |---|---|---|
> | Контейнер застосунку | образ із `Dockerfile` (Node 24, `output: "standalone"`) | один екземпляр; користувач не root; файлова система лише для читання, окрім тому `/data` |
> | Том `/data` | SQLite-файл з WAL | локальний диск сервера; резервної копії немає (відкладена, spec §3, ризик у §11) |
> | Мережа | окрема Docker-мережа лише з двох контейнерів | не підключена до мережі Home Assistant; застосунок слухає лише в цій мережі |
>
> — `sad.md §7 Deployment view, Вузли й параметри, abridged` · full text: [sad.md](../sad.md)

**Джерело задачі (sad §11):**

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | `Dockerfile` не відповідає §7: немає `USER` (контейнер від root), запускається лише `node server.js` без міграцій, файлова система не лише для читання | Medium | додати непривілейованого користувача, застосування міграцій при старті й read-only з томом `/data`; due: before `/sdd:tasks` | Igor |
>
> — `sad.md §11 Risks and technical debt, abridged` · full text: [sad.md](../sad.md)

**Форма міграцій (down поза журналом):**

> - **Finding F-3 (drizzle-kit і down):** `drizzle-kit` генерує лише прямі міграції (`NNNN_name.sql` + `meta/_journal.json`) і не знає `.down.sql`. Застейджені пари переносяться так: `.up.sql` → `migrations/NNNN_<name>.sql` (+ запис у журналі), `.down.sql` → поруч як `NNNN_<name>.down.sql` поза журналом. Рішення про форму промоції ухвалює `implement`.
>
> — `data-model.md §Findings, F-3, verbatim` · full text: [data-model.md](../data-model.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)). Додається `GET /healthz` — його реалізує T26, тут лише лишається порт відкритим.

## Acceptance criteria

**Критерій приймання — NFR зі spec §6 (AC зі spec §5 для цієї задачі немає):**

> | Aspect | Target | Measurement |
> |---|---|---|
> | Доступність | ≥ 99 % на місяць (≈ 7 год простою) | зовнішня перевірка доступності, місячне вікно |
>
> — `spec.md §6, NFR table, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Додати `USER node` (або власного користувача без root) і `chown` лише тому `/data` — `Dockerfile`.
- [ ] Створити `src/cli/migrate.ts`: застосовує `migrations/` через drizzle-мігратор, ігнорує `*.down.sql` — `src/cli/migrate.ts`.
- [ ] Обрати спосіб збирання CLI в образ (за замовчуванням `esbuild` → `dist/cli/*.mjs`; `esbuild` уже є як залежність `drizzle-kit`), додати скрипт `build:cli` у `package.json` і виклик у `Dockerfile` — `package.json`, `Dockerfile`.
- [ ] Створити точку входу контейнера: спершу `node dist/cli/migrate.mjs`, потім `node server.js` — `docker-entrypoint.sh`, `Dockerfile`.
- [ ] Підготувати файлову систему лише для читання: `.next/cache` і `/tmp` як tmpfs, запис лише в `/data` — `Dockerfile`, `docker-entrypoint.sh`.
- [ ] Додати `.dockerignore` (`data/`, `node_modules/`, `test-results/`, `*.xlsx`) — `.dockerignore`.

## Edge cases

| Case | Behaviour |
|---|---|
| Повторний старт на вже мігрованій базі | Міграції не падають і нічого не змінюють (ідемпотентно). |
| Том `/data` не змонтований або недоступний на запис | Контейнер завершується з ненульовим кодом і зрозумілим повідомленням, а не стартує з порожньою базою в read-only шарі. |
| Залежності CLI відсутні в standalone-збірці Next | Встановити production-залежності в образ (`npm ci --omit=dev` у фінальному шарі) або винести CLI в окремий бандл; вибір зафіксувати в `Dockerfile`. |
| Файл `*.down.sql` у `migrations/` | Міграція його не застосовує. |

## Definition of Done

- [ ] `docker build` проходить; `docker run --read-only --user node -v <tmp>:/data` стартує, `curl` до кореня відповідає.
- [ ] Другий запуск тієї ж команди на тому ж томі не падає на міграціях.
- [ ] `npm run lint` і `npm test` чисті.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
