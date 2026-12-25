---
id: T56
title: "Довести імпорт: валідація рішень, список пропущених, блок у pending, рішення для партій, шум у коефіцієнті"
layer: "app"
deps: ["T44"]
blocks: []
acs: ["AC-39", "AC-40", "AC-41"]
files_hint: ["src/modules/import", "src/cli/import.ts", "tests/import.test.ts", "docs/features/cooling-systems/spec.md", "docs/features/cooling-systems/import-mapping.md"]
owner: "Igor Black"
estimate: "L"
status: "todo"
step: "SELECT"
---

# T56 — Довести імпорт: валідація рішень, список пропущених, блок у pending, рішення для партій, шум у коефіцієнті

Follow-up з повторного рев'ю `_review/review-2026-12-25-r2.md` (R4). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

Рішення без стану не вигадують стан (правило кольору або pending); skip лише при === true; config перевіряється на вході з AppError; звіт називає пропущені рядки; PendingRow має блок, USAGE описує skip/values/batchDecisions; партії без назви/ціни можна доповнити values, batchesCount у звірці; hundredths поглинає двійковий шум; spec AC-39/AC-41 доповнено; питання про BJ повернуто Власнику.

## Acceptance criteria

AC-39, AC-40, AC-41 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
