---
id: T3
title: "Додати спільні UI-компоненти, навігацію та екран несправності"
layer: "ui"
deps: []
blocks: ["T5", "T8", "T15", "T17"]
acs: ["AC-25"]
files_hint: ["src/shared/ui/", "src/app/layout.tsx", "src/app/error.tsx"]
owner: "Igor Black"
estimate: "M"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T3 — Додати спільні UI-компоненти, навігацію та екран несправності

## Place in the sequence

- **Blocked by:** — · **Blocks:** T5 — Реалізувати модуль налаштувань і сторінку /settings, T8 — Зробити сторінку складу та діалоги партії, T15 — Зробити сторінку списку замовлень із боргом і відборами, T17 — Зробити форму нового замовлення з розрахунком · **Wave:** 1.
- **Lane:** own lane.

## Why (user story)

> **As a** Власник
> **I want** бачити борг Підряднику й позначати виплачені замовлення
> **So that** я знав, скільки і за що ще маю переказати
>
> — `spec.md §4, US-08, verbatim` · [повний текст](../spec.md)

Ця задача дає спільний каркас сторінок, які відкриває лише Власник на своєму комп'ютері.

## Inlined context

> Угорі кожної сторінки три розділи: «Замовлення» (стартовий), «Склад», «Налаштування». Поточний виділений.
> **fault:** замість вмісту сторінки Alert «Не вдалося зв'язатися з базою. Перевірте, що Docker запущений.» і Button «Спробувати ще раз».
> **loading:** N/A для всіх екранів.
>
> — `screens.md §Спільне для всіх екранів, abridged` · [повний текст](../screens.md)

> Textarea, Badge, Alert — нові; Input, Select, Checkbox, Table, Dialog, Form — з інвентарю; у `src/shared/ui/` наразі є лише Button.
>
> — `screens.md §New components, abridged` · [повний текст](../screens.md)

> shadcn/ui, копії компонентів у `src/shared/ui/`; CSS-змінні в `src/app/globals.css`; Tailwind CSS.
>
> — `architecture-map.md §Frontend / UI foundation, abridged` · [повний текст](../../../architecture-map.md)

- Примітка розбиття: Компоненти додавати через shadcn CLI за `components.json`, поруч із `button.tsx`.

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

- [ ] `src/shared/ui/`: input, select, checkbox, table, dialog, form, textarea, badge, alert
- [ ] `src/app/layout.tsx`: навігація з виділенням поточного розділу
- [ ] `src/app/error.tsx`: Alert і «Спробувати ще раз»

## Edge cases

| Case | Behaviour |
|---|---|
| База не запущена | замість вмісту сторінки Alert, навігація лишається |

## Definition of Done

- [ ] `pnpm build` проходить; три посилання видно, поточне виділене
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
