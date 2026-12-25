---
id: T53
title: "Preview і поля редагування перенесеного замовлення показують збережені гроші"
layer: "ui"
deps: ["T41", "T45"]
blocks: []
acs: ["AC-40", "AC-51", "AC-67"]
files_hint: ["src/modules/orders/app/write.ts", "src/app/(app)/orders/new/order-form.tsx", "src/app/_lib/order-form.ts", "tests/orders-edit.test.ts", "tests/e2e/order-edit-cancel.spec.ts", "tests/e2e/seed.ts"]
owner: "Igor Black"
estimate: "S"
status: "done"
step: "COMMIT"
---

# T53 — Preview і поля редагування перенесеного замовлення показують збережені гроші

Follow-up з повторного рев'ю `_review/review-2026-12-25-r2.md` (R2). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

previewFieldsEdit для origin=imported повертає збережені netProfitKop/payoutKop; поля суми й «Без податку» read-only з поясненням; тест із ненульовими сумами; e2e більше не закріплює редагованість суми.

## Acceptance criteria

AC-40, AC-51, AC-67 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
