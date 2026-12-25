---
id: T46
title: "Підсилити тести: e2e AC-71/54/68/55, перевірка «віддано» що може впасти, охоронець Server Actions"
layer: "tests"
deps: ["T39", "T40", "T45"]
blocks: []
acs: ["AC-71", "AC-54", "AC-68", "AC-55", "AC-02", "AC-25"]
files_hint: ["tests/e2e", "tests/orders-status.test.ts", "tests/server-actions-guard.test.ts"]
owner: "Igor Black"
estimate: "M"
status: "done"
step: "COMMIT"
---

# T46 — Підсилити тести: e2e AC-71/54/68/55, перевірка «віддано» що може впасти, охоронець Server Actions

Follow-up з рев'ю `_review/review-2026-12-25.md` (G7). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

Додані відсутні кроки test-plan; assertions «віддано» перевіряють data-status; server-actions-guard ловить інші форми експорту й inline use server, виняток лише loginAction.

## Acceptance criteria

AC-71, AC-54, AC-68, AC-55, AC-02, AC-25 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
