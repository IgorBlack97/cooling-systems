---
id: T44
title: "Довести імпорт до справжньої таблиці: рішення «пропустити», рядки без назви, попередження про коефіцієнт"
layer: "app"
deps: ["T22", "T23"]
blocks: []
acs: ["AC-39", "AC-40", "AC-41"]
files_hint: ["src/modules/import", "src/modules/orders/app/import-orders.ts", "tests/import.test.ts", "docs/features/cooling-systems/import-mapping.md"]
owner: "Igor Black"
estimate: "L"
status: "done"
step: "COMMIT"
---

# T44 — Довести імпорт до справжньої таблиці: рішення «пропустити», рядки без назви, попередження про коефіцієнт

Follow-up з рев'ю `_review/review-2026-12-25.md` (G5). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

decisions уміють «пропустити» і значення полів та діють на партії; заповнені рядки без назви потрапляють у pending й у expect; попередження про коефіцієнт; 0.91 і 91 приймаються. Питання до Власника: джерело чистого прибутку замість BJ і збереження назви (AZ) — виконано після відповіді.

## Acceptance criteria

AC-39, AC-40, AC-41 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
