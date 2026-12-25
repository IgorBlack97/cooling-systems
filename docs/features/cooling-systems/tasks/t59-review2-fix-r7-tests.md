---
id: T59
title: "Закрити залишок слабких тестів: e2e AC-54 і AC-68, перевірка в AC-11, guard Server Actions, чесні назви"
layer: "tests"
deps: ["T51", "T52", "T53", "T54", "T55"]
blocks: []
acs: ["AC-54", "AC-68", "AC-11", "AC-02", "AC-32", "AC-57"]
files_hint: ["tests/e2e", "tests/server-actions-guard.test.ts", "tests/orders-status.test.ts"]
owner: "Igor Black"
estimate: "M"
status: "done"
step: "COMMIT"
---

# T59 — Закрити залишок слабких тестів: e2e AC-54 і AC-68, перевірка в AC-11, guard Server Actions, чесні назви

Follow-up з повторного рев'ю `_review/review-2026-12-25-r2.md` (R7). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

E2E відкриває /payouts після зняття оплати й перевіряє «Коригування»; e2e скидання ручного вибору партії; відмова зберегти в AC-11 чекає alert; guard дозволяє лише export async function/type і обходить весь src; назви AC-32/AC-57 відповідають кроками.

## Acceptance criteria

AC-54, AC-68, AC-11, AC-02, AC-32, AC-57 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
