---
id: T39
title: "Виправити баланс виплат: `given` не зменшується, `unmarkGiven` перевіряє стан"
layer: "app"
deps: ["T15"]
blocks: []
acs: ["AC-71", "AC-32", "AC-50", "AC-54", "AC-70"]
files_hint: ["src/modules/payouts/domain/payout.ts", "src/modules/payouts/app/service.ts", "tests/payouts.test.ts"]
owner: "Igor Black"
estimate: "S"
status: "done"
step: "COMMIT"
---

# T39 — Виправити баланс виплат: `given` не зменшується, `unmarkGiven` перевіряє стан

Follow-up з рев'ю `_review/review-2026-12-25.md` (G1). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

markGiven додає лише відсутню готівку й ніколи не зменшує given; unmarkGiven відмовляє, якщо рядок не «віддано»/замовлення скасоване чи не оплачене; інтеграційні тести на сценарії з review G1 (A=681/C=500; застаріла вкладка).

## Acceptance criteria

AC-71, AC-32, AC-50, AC-54, AC-70 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
