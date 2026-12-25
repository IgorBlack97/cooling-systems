---
id: T43
title: "Блокування входу на 15 хвилин від десятої невдачі й резервування спроби до хешування"
layer: "app"
deps: ["T12"]
blocks: []
acs: ["AC-03"]
files_hint: ["src/modules/auth/app/service.ts", "src/modules/auth/infra", "src/shared/db/schema", "migrations", "tests/auth.test.ts"]
owner: "Igor Black"
estimate: "M"
status: "done"
step: "COMMIT"
---

# T43 — Блокування входу на 15 хвилин від десятої невдачі й резервування спроби до хешування

Follow-up з рев'ю `_review/review-2026-12-25.md` (G4). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

login_locks (нова міграція) зберігає blocked_until від десятої невдачі; спроба резервується в одній синхронній транзакції до scrypt; тести: розтягнуті в часі невдачі й понад 10 паралельних спроб.

## Acceptance criteria

AC-03 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
