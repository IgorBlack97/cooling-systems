---
id: T38
title: "Описати розгортання: compose із cloudflared, чекліст Cloudflare Access, створення акаунтів, перевірка доступності"
layer: "docs"
deps: ["T3", "T26"]
blocks: []
acs: []
files_hint: ["deploy/docker-compose.yml", "deploy/README.md"]
owner: "Igor Black"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T38 — Описати розгортання: compose із cloudflared, чекліст Cloudflare Access, створення акаунтів, перевірка доступності

## Place in the sequence

- **Blocked by:** T3 — Захистити контейнер і додати запуск міграцій та CLI-команд при старті, T26 — Збудувати екран входу SCR-01, захист усіх сторінок і дій та /healthz · **Blocks:** — · **Wave:** 6, стартує після завершення T3, T26 (найдовший ланцюг до цієї задачі).
- **Lane:** own lane (спільних файлів з іншими задачами немає).

## Why (user story)

> Історія та залишки з Excel переносяться без втрат, а дані двох користувачів захищені від стороннього доступу, так що Excel більше не потрібен. Захист від втрати диска (резервна копія) відкладено, див. §3.
>
> — `spec.md §2, Goal 4, verbatim` · full text: [spec.md](../spec.md)

Ця задача не змінює код застосунку: вона фіксує розгортання на домашньому сервері так, щоб політику Access (яка живе в панелі Cloudflare) можна було перевірити за чеклістом.

## Inlined context

**Рішення ADR (тунель і Access):**

> **Chosen:** варіант 1. Перед застосунком стоять і тунель, і Cloudflare Access із політикою «дозволено лише дві пошти Власника й Батька». Застосунок **не довіряє** заголовкам Cloudflare як ідентичності: його власний вхід лишається єдиним джерелом правди, Access є додатковою брамою (defence in depth). Єдиний виняток із політики Access — адреса `/healthz` для зовнішньої перевірки доступності (spec §6 NFR «Доступність»), яка повертає лише «ok» і стан підключення до бази, без даних.
>
> — `ADR-0002 §Decision outcome, verbatim` · full text: [ADR-0002](../adr/0002-put-cloudflare-tunnel-and-access-in-front-of-the-app.md)

> - `GET /healthz` поза Access повертає лише «ok» і стан бази (без даних); його опитує зовнішня служба доступності, ціль ≥ 99 % на місяць (ціль 3, §10).
> - Логи JSON у stdout без імен клієнтів і ТТН; журнал подій входу (успіх, невдача, блокування) без паролів.
> - Метрики часу: тривалість сценарію створення замовлення й завантаження панелі пишуться в лог, щоб звірити p95 зі spec §6.
> - Алерти: недоступність `/healthz` довше за налаштований у службі доступності проміжок; окремої системи метрик немає (ціль 3).
> - Трасування: немає, один процес.
>
> — `sad.md §7 Deployment view, Monitoring, verbatim` · full text: [sad.md](../sad.md)

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | Злам застосунку на сервері з Home Assistant може дати шлях до домашньої автоматизації (idea-brief §6) | Medium | ізольована Docker-мережа без доступу до Home Assistant, не root, файлова система лише для читання, Access і тунель (ADR-0002), security review (spec §6.1: Required); due: before першого розгортання | Igor |
> | Політика Cloudflare Access живе в панелі Cloudflare, не в репозиторії, і залежить від умов безкоштовного рівня Zero Trust | Medium | чекліст налаштування й перевірка при розгортанні (§7), власний вхід лишається другою брамою (ADR-0003); due: before першого розгортання | Igor |
>
> — `sad.md §11 Risks and technical debt, abridged` · full text: [sad.md](../sad.md)

> | Вузол | Що там | Примітки |
> |---|---|---|
> | Контейнер cloudflared | тунель до Cloudflare | з'єднання назовні, вхідних портів немає; токен тунелю в секреті середовища, не в репозиторії |
> | Мережа | окрема Docker-мережа лише з двох контейнерів | не підключена до мережі Home Assistant; застосунок слухає лише в цій мережі |
> | Cloudflare Access | політика на дві дозволені пошти | живе в панелі Cloudflare, не в репозиторії: потрібен чекліст налаштування й перевірка при розгортанні (ADR-0002) |
>
> — `sad.md §7 Deployment view, Вузли й параметри, abridged` · full text: [sad.md](../sad.md)

**Fallback:** якщо зріз недостатній, неоднозначний або суперечить коду — відкрити названий файл повністю ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md) · [adr/](../adr/)) і діяти за ним. Не вигадувати відсутнє.

## Data delta

No DB changes.

## API contract

Internal — no public API surface (`api` N/A: [api-sync-report.md](../contracts/api-sync-report.md)). (`/healthz` — T26.)

## Acceptance criteria

**Критерій приймання — NFR зі spec §6 (AC зі spec §5 для цієї задачі немає):**

> | Aspect | Target | Measurement |
> |---|---|---|
> | Доступність | ≥ 99 % на місяць (≈ 7 год простою) | зовнішня перевірка доступності, місячне вікно |
>
> — `spec.md §6, NFR table, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `deploy/docker-compose.yml`: контейнер застосунку (образ з T3, не root, read-only, том `/data`) і `cloudflared`, окрема Docker-мережа без доступу до Home Assistant; токен тунелю з секрету середовища — `deploy/docker-compose.yml`.
- [ ] `deploy/README.md`: чекліст налаштування Cloudflare Access (дозволені лише дві пошти, виняток `/healthz`), перевірка політики перед першим вхідним трафіком — `deploy/README.md`.
- [ ] Кроки першого запуску: створення двох акаунтів (`accounts create`), перевірка `/healthz`, звірка перенесення (`import`), нагадування, що Excel не видаляти до появи резервної копії (sad §11) — `deploy/README.md`.
- [ ] Налаштування зовнішньої служби доступності на `/healthz` (місячне вікно, ≥ 99 %) — `deploy/README.md`.

## Edge cases

| Case | Behaviour |
|---|---|
| Токен тунелю потрапив у репозиторій | Заборонено: лише змінна середовища/секрет, `.env` у `.gitignore`. |
| Політику Access не перевірено | Розгортання не вважається завершеним: чекліст містить явну перевірку з стороннього пристрою. |
| Резервної копії немає | Прийнятий ризик (spec §3): runbook прямо попереджає й вимагає зберегти Excel. |

## Definition of Done

- [ ] `docker compose -f deploy/docker-compose.yml config` проходить.
- [ ] У `deploy/` немає секретів.
- [ ] Чекліст Access і кроки першого запуску присутні в `deploy/README.md`.
- [ ] кожне Hard Rule, процитоване вище, досі виконується
- [ ] `npm run lint` і `npx tsc --noEmit` чисті
