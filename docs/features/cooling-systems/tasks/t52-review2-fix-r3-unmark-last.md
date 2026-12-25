---
id: T52
title: "Знімати «віддано» лише в межах останньої відмітки (закрити TBD-5)"
layer: "app"
deps: ["T51"]
blocks: []
acs: ["AC-70", "AC-71", "AC-54"]
files_hint: ["src/modules/payouts", "src/shared/db/schema", "migrations", "tests/payouts.test.ts", "tests/migrations.test.ts", "docs/features/cooling-systems/adr", "docs/features/cooling-systems/data-model.md", "docs/features/cooling-systems/sad.md"]
owner: "Igor Black"
estimate: "M"
status: "todo"
step: "SELECT"
---

# T52 — Знімати «віддано» лише в межах останньої відмітки (закрити TBD-5)

Follow-up з повторного рев'ю `_review/review-2026-12-25-r2.md` (R3). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

Зберігається сума, додана останньою відміткою «віддано»; unmarkGiven знімає лише її; сценарії «681 віддано → оплату знято → оплачено → Віддано → Зняти відмітку» і «Віддати решту → Зняти» не стирають раніше віддане; міграція оборотна; ADR-0006, sad §11, TBD-5, data-model оновлено; інтеграційні тести.

## Acceptance criteria

AC-70, AC-71, AC-54 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
