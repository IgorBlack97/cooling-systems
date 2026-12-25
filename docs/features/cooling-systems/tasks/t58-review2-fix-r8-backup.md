---
id: T58
title: "Бекап поза репозиторієм і ignore для *.db"
layer: "infra"
deps: ["T47"]
blocks: []
acs: []
files_hint: [".gitignore", ".dockerignore", "deploy/README.md", "tests/deploy-hygiene.test.ts"]
owner: "Igor Black"
estimate: "S"
status: "done"
step: "COMMIT"
---

# T58 — Бекап поза репозиторієм і ignore для *.db

Follow-up з повторного рев'ю `_review/review-2026-12-25-r2.md` (R8). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

deploy/README.md копіює базу в теку поза репозиторієм; *.db, *.db-wal, *.db-shm у .gitignore і .dockerignore; перевірка в tests/deploy-hygiene.test.ts.

## Acceptance criteria

— (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
