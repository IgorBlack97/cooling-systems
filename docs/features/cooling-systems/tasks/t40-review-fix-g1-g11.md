---
id: T40
title: "Показати на екрані виплат різницю due≠given і дії «довіддати» та «зняти відмітку»; попередження «100 грн» з domain"
layer: "ui"
deps: ["T39"]
blocks: []
acs: ["AC-57", "AC-26", "AC-70"]
files_hint: ["src/app/(app)/payouts/payouts-view.tsx", "src/modules/payouts/domain/balance.ts", "src/modules/payouts/app/service.ts"]
owner: "Igor Black"
estimate: "M"
status: "done"
step: "COMMIT"
---

# T40 — Показати на екрані виплат різницю due≠given і дії «довіддати» та «зняти відмітку»; попередження «100 грн» з domain

Follow-up з рев'ю `_review/review-2026-12-25.md` (G1,G11). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

Рядок у «Коригуванні» показує залишок в обидва боки (належить/переплачено) і має дії; попередження про прибуток <100 грн береться з payoutBelowThreshold (не з payoutKop===0).

## Acceptance criteria

AC-57, AC-26, AC-70 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
