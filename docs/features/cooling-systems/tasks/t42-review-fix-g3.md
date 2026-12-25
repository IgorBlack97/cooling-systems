---
id: T42
title: "Перевіряти активність довідника лише при зміні посилання; виключити архівовані зі «Закінчується»"
layer: "app"
deps: ["T16", "T14"]
blocks: []
acs: ["AC-64", "AC-67", "AC-59", "AC-07", "AC-36"]
files_hint: ["src/modules/orders/app/write.ts", "src/modules/inventory/app/service.ts", "src/app/(app)/orders/[id]/page.tsx", "src/modules/dashboard/app/get-dashboard.ts"]
owner: "Igor Black"
estimate: "M"
status: "done"
step: "COMMIT"
---

# T42 — Перевіряти активність довідника лише при зміні посилання; виключити архівовані зі «Закінчується»

Follow-up з рев'ю `_review/review-2026-12-25.md` (G3). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

Незмінене архівне джерело/магазин/компонент не блокує збереження; форма редагування показує поточне архівне джерело; архівований компонент не потрапляє в low-stock.

## Acceptance criteria

AC-64, AC-67, AC-59, AC-07, AC-36 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
