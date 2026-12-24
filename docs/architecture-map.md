---
status: current
mode: greenfield-bootstrap
updated_at: "2026-12-23"
reflects_commit: "42dd862"
language: "typescript"
build_cmd: "npm run build"
test_cmd: "npm test"
lint_cmd: "npm run lint"
migration_tool: "drizzle-kit"
frontend: "next.js (react)"
---

# Architecture map — cooling-systems

> Цільова основа (greenfield-bootstrap) CRM для обліку виробів охолодження: склад по партіях,
> замовлення, виплати татові. Код ще не існує; карта фіксує вибір, зроблений разом із власником
> 2026-12-23, і є правилами для `scaffold` та кожної наступної фічі. Після `scaffold` запустіть
> `survey` ще раз, щоб карта відбивала реальний код. Джерело наміру: `docs/idea-brief.md`.

## Stack

- Мова / середовище: TypeScript на Node.js (owner-confirmed 2026-12-23; ADR-0001)
- Фреймворк: Next.js (App Router), сторінки і серверна логіка в одному застосунку
- Дані: SQLite (один файл), Drizzle ORM; міграції `drizzle-kit` (ADR-0003)
- Сума грошей: цілі числа в копійках, жодних чисел із плаваючою комою
- Збірка / тест / лінт: `npm run build` / `npm test` (Vitest) / `npm run lint` (ESLint); наскрізні тести Playwright
- Запуск: Docker-контейнер на сервері Home Assistant; назовні через Cloudflare Tunnel (пропозиція: Cloudflare Access перед застосунком)

## C4 — цільова система

```mermaid
C4Container
    title Target containers - cooling-systems
    Person(owner, "Owner", "creates orders, manages stock")
    Person(father, "Father", "sees payouts, manages stock")
    System_Ext(cf, "Cloudflare", "tunnel and edge access")
    Container(web, "CRM app", "Next.js, TypeScript", "pages, server logic, domain rules")
    ContainerDb(db, "SQLite file", "SQLite", "stock batches, orders, payouts")
    Rel(owner, cf, "uses", "HTTPS")
    Rel(father, cf, "uses", "HTTPS")
    Rel(cf, web, "forwards requests", "tunnel")
    Rel(web, db, "reads and writes", "SQL")
```

## Module inventory

Цільовий склад модулів (ще не створені; шлях `src/modules/<module>/{domain,app,infra}`):

| Module | Path | Layers | Wired at | Responsibility |
|---|---|---|---|---|
| inventory | `src/modules/inventory` | domain/app/infra | UNKNOWN (до scaffold) | компоненти, магазини, партії, розподіли, FIFO, залишки, пороги, пресети |
| orders | `src/modules/orders` | domain/app/infra | UNKNOWN | замовлення, джерела, налаштування (коефіцієнт, ціна грама), статуси, скасування, збиток, знімки грошей, розрахунок виплати |
| payouts | `src/modules/payouts` | domain/app/infra | UNKNOWN | виплата `due`/`given`, баланс Батька (отримує факти від `orders`, не залежить від нього) |
| dashboard | `src/modules/dashboard` | domain/app | UNKNOWN | лише читає: залишки, закуплено й продано, комплекти за пресетами, «закінчується» |
| import | `src/modules/import` | domain/app/infra | UNKNOWN | одноразова міграція з `Deye fan frame.xlsx` (заморожена історія) |
| auth | `src/modules/auth` | app/infra | UNKNOWN | два акаунти з однаковими правами |

## Conventions (правила для нових фіч)

Цитат на файли ще немає: код не створено. Правила закріплені цією картою і перевіряються під час `scaffold`.

- **Шари модуля:** `domain` (чисті правила без залежностей) → `app` (сценарії) → `infra` (БД, Drizzle). Сторінки в `src/app` викликають лише `app`.
- **Бізнес-правила в `domain`:** FIFO по партіях, коефіцієнт 0,93, виплата − 100 грн; жодних правил у сторінках чи SQL.
- **Помилки:** єдиний тип `AppError` з полями `code` і `message`.
- **Ідентифікатори:** генеруються застосунком, впорядковані за часом (наприклад UUIDv7); номер замовлення окреме поле.
- **Гроші:** цілі числа в копійках; ціна за грам друку теж у копійках.
- **Персистентність:** лише через `infra` модуля; БД лише зберігає, логіка не в тригерах.
- **Міграції:** `drizzle-kit`, каталог `migrations/`, кожна міграція зворотна або ідемпотентна.
- **Тести:** Vitest для юніт- і інтеграційних тестів (інтеграційні на тимчасовій SQLite), Playwright для 1–2 наскрізних сценаріїв; поруч із кодом файл `*.test.ts`.
- **Міжмодульна взаємодія:** прямі виклики через публічний інтерфейс `app` модуля, без подій.
- **UI / стилі:** обирається в `design-system` (ще не вирішено).

## Datastores

| Store | Engine | Accessed via | Notes |
|---|---|---|---|
| Основна база | SQLite (файл на сервері Home Assistant) | Drizzle ORM у `infra` | єдина копія фінансів і виплат після відмови від Excel; бекап поза сервером обов'язковий (механізм вирішується в `specify`/`design`) |

## Frontend / UI foundation

Фронтенд є (Next.js, React), але бібліотека компонентів і стилі ще не обрані. Це робить `/sdd:design-system`. До того UI-рішень не фіксуємо.

## Where things live / closest precedents

- Новий модуль → `src/modules/<module>/{domain,app,infra}`; прецедентів ще немає (після `scaffold` базовим стане перший модуль).
- Нова сторінка → `src/app/...`, викликає `app` потрібного модуля.
- Нова міграція → `migrations/`.

## Constraints & known tech-debt

- Деплой: Cloudflare + сервер Home Assistant, база там само (owner-required, `docs/idea-brief.md` §5).
- Рівно два акаунти з однаковими правами (owner-required).
- Бекап поза сервером і шар захисту від зовнішнього доступу до даних клієнтів не вирішені (`docs/idea-brief.md` §8); блокують перенесення реальних даних і деплой.
- Історія з Excel переноситься замороженою, не перераховується за FIFO (owner-accepted).

## Reconciliation with the authored architecture doc

Авторського архітектурного документа немає; ця карта є поточним еталоном. Вибір стека й стилю зафіксовано в `docs/adr/0001`–`0003`.
