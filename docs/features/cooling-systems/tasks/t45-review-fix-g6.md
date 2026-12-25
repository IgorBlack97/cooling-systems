---
id: T45
title: "Виправити розрахунок у формі замовлення: ручний вибір, нестача, помилки preview, preview редагування"
layer: "ui"
deps: ["T30", "T32"]
blocks: []
acs: ["AC-10", "AC-11", "AC-12", "AC-21", "AC-67", "AC-68", "AC-75"]
files_hint: ["src/app/_lib/order-form.ts", "src/modules/orders/app/write.ts", "src/app/(app)/orders/new/order-form.tsx"]
owner: "Igor Black"
estimate: "M"
status: "done"
step: "COMMIT"
---

# T45 — Виправити розрахунок у формі замовлення: ручний вибір, нестача, помилки preview, preview редагування

Follow-up з рев'ю `_review/review-2026-12-25.md` (G6). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

Ручний режим завжди передає picks (порожній = усе бракує); при нестачі чи помилці preview суми не показуються; preview редагування використовує активні розподіли замовлення.

## Acceptance criteria

AC-10, AC-11, AC-12, AC-21, AC-67, AC-68, AC-75 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
