---
id: T41
title: "Заморозити гроші перенесених замовлень при редагуванні та заборонити зміну їхньої суми"
layer: "app"
deps: ["T18"]
blocks: []
acs: ["AC-40", "AC-51", "AC-53", "AC-67"]
files_hint: ["src/modules/orders/app/write.ts", "src/app/_lib/order-form.ts", "tests/orders-edit.test.ts", "docs/features/cooling-systems/spec.md"]
owner: "Igor Black"
estimate: "M"
status: "done"
step: "COMMIT"
---

# T41 — Заморозити гроші перенесених замовлень при редагуванні та заборонити зміну їхньої суми

Follow-up з рев'ю `_review/review-2026-12-25.md` (G2). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

Для origin=imported updateOrder не перераховує прибуток і виплату та не викликає syncDue; зміна суми або «без податку» → AppError; тест «змінено лише ім'я/ТТН — net/payout/due ті самі»; spec AC-67 звужено для перенесених.

## Acceptance criteria

AC-40, AC-51, AC-53, AC-67 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
