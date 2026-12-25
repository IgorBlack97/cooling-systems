---
id: T51
title: "Рахувати залишок виплати в domain і показувати «віддано X, лишилось Y»; панель скасування за givenKop"
layer: "ui"
deps: ["T40"]
blocks: []
acs: ["AC-50", "AC-57", "AC-71", "AC-32"]
files_hint: ["src/modules/payouts/domain", "src/modules/payouts/app/service.ts", "src/app/(app)/payouts", "src/app/(app)/orders/[id]/page.tsx", "tests/payouts.test.ts"]
owner: "Igor Black"
estimate: "S"
status: "todo"
step: "SELECT"
---

# T51 — Рахувати залишок виплати в domain і показувати «віддано X, лишилось Y»; панель скасування за givenKop

Follow-up з повторного рев'ю `_review/review-2026-12-25-r2.md` (R1). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

Залишок рахується в payouts/domain тим самим правилом, що markGiven (з урахуванням погашеного боргу); рядок не показує «ще належить» і «Віддати решту», коли залишку немає; рядок «не віддано» показує вже зараховану суму; панель скасування спирається на givenKop>0; тест «борг → Віддано → залишку й кнопки немає»; тест «Зняти відмітку» може впасти.

## Acceptance criteria

AC-50, AC-57, AC-71, AC-32 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
