---
id: T4
title: "Відхиляти запити з чужим заголовком Host"
layer: "wiring"
deps: []
blocks: ["T20"]
acs: ["AC-25"]
files_hint: ["src/proxy.ts", "tests/integration/app.smoke.test.ts"]
owner: "Igor Black"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T4 — Відхиляти запити з чужим заголовком Host

## Place in the sequence

- **Blocked by:** — · **Blocks:** T20 — Перевірити одночасне списання та швидкодію · **Wave:** 1.
- **Lane:** спільні файли з T15 — серіалізується.

## Why (user story)

> **As a** Власник
> **I want** бачити борг Підряднику й позначати виплачені замовлення
> **So that** я знав, скільки і за що ще маю переказати
>
> — `spec.md §4, US-08, verbatim` · [повний текст](../spec.md)

Ця задача закриває доступ до даних і грошей усім, крім Власника на його комп'ютері.

## Inlined context

> **Hard rule:** застосунок і база слухають лише `127.0.0.1`; запити з іншим заголовком `Host`, ніж `localhost:4888` чи `127.0.0.1:4888`, відхиляються.
>
> — `sad.md §8, Access, abridged` · [повний текст](../sad.md)

> AC-25 не є сценарієм виконання.
>
> — `sad.md §6, Покриття без окремого потоку, abridged` · [повний текст](../sad.md)

- Примітка розбиття: У Next.js 16 це `src/proxy.ts`.
- Примітка розбиття: `tests/integration/app.smoke.test.ts` запускає застосунок на випадковому порту, тож після цієї задачі зламається. `fetch` не дає підмінити `Host`: переписати запит на `node:http` із заголовком `127.0.0.1:4888`. Правило не послаблювати.

**Fallback:** цього бракує або код суперечить — прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [screens](../screens.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-25 (US-08) — authorization

> **Given** CRM працює на комп'ютері Власника
> **When** Підрядник або будь-хто інший намагається відкрити її з іншого пристрою
> **Then** CRM і дані про замовлення, клієнтів та гроші для нього недоступні
>
> — `spec.md §5, AC-25, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] `src/proxy.ts`: allowlist двох значень `Host`, інакше 403
- [ ] `tests/integration/app.smoke.test.ts`: дозволений і чужий `Host`

## Edge cases

| Case | Behaviour |
|---|---|
| `Host: evil.example:4888` або IP з локальної мережі | 403, вміст не віддається |
| POST серверної дії з чужим `Host` | так само 403 |

## Definition of Done

- [ ] інтеграційний тест: `127.0.0.1:4888` проходить, чужий `Host` отримує 403
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
