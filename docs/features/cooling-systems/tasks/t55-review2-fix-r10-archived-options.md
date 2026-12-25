---
id: T55
title: "Форми редагування пропонують лише активні записи плюс поточний"
layer: "ui"
deps: ["T42"]
blocks: []
acs: ["AC-64"]
files_hint: ["src/app/(app)/orders/[id]/page.tsx", "src/app/(app)/orders/new/order-form.tsx", "src/app/(app)/stock/batches/[id]/page.tsx"]
owner: "Igor Black"
estimate: "S"
status: "todo"
step: "SELECT"
---

# T55 — Форми редагування пропонують лише активні записи плюс поточний

Follow-up з повторного рев'ю `_review/review-2026-12-25-r2.md` (R10). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

Список компонентів у формі замовлення й магазинів у формі партії містить активні записи плюс поточний (як для джерел); тест.

## Acceptance criteria

AC-64 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
