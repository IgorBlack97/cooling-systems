---
id: T50
title: "Прибрати розбіжності: AC-64 про пресет, цілі picks у planAllocation, одна функція вартості друку"
layer: "app"
deps: ["T7", "T17"]
blocks: []
acs: ["AC-64", "AC-10", "AC-61"]
files_hint: ["src/modules/inventory/domain/allocation.ts", "src/modules/orders/domain/money.ts", "src/modules/orders/app/write.ts", "docs/features/cooling-systems/spec.md"]
owner: "Igor Black"
estimate: "S"
status: "done"
step: "COMMIT"
---

# T50 — Прибрати розбіжності: AC-64 про пресет, цілі picks у planAllocation, одна функція вартості друку

Follow-up з рев'ю `_review/review-2026-12-25.md` (G11,G12). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

spec AC-64 і текст підтвердження: пресет видаляється завжди; planAllocation вимагає ціле >0 для кожного pick; printCostKop у domain/money.ts.

## Acceptance criteria

AC-64, AC-10, AC-61 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
