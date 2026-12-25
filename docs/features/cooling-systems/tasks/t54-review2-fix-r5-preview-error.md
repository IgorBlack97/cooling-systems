---
id: T54
title: "Показувати помилку preview замість «0,00 ₴» у формі замовлення"
layer: "ui"
deps: ["T53"]
blocks: []
acs: ["AC-75", "AC-10"]
files_hint: ["src/app/(app)/orders/new/order-form.tsx", "src/app/_lib/order-form.ts"]
owner: "Igor Black"
estimate: "S"
status: "done"
step: "COMMIT"
---

# T54 — Показувати помилку preview замість «0,00 ₴» у формі замовлення

Follow-up з повторного рев'ю `_review/review-2026-12-25-r2.md` (R5). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

При error у відповіді preview прибуток і виплата показують «—» і повідомлення; тест стану помилки.

## Acceptance criteria

AC-75, AC-10 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
