---
id: T47
title: "Закрити витік приватних файлів: .gitignore, .dockerignore, резервна копія з WAL"
layer: "infra"
deps: ["T38"]
blocks: []
acs: []
files_hint: [".gitignore", ".dockerignore", "deploy/README.md"]
owner: "Igor Black"
estimate: "S"
status: "done"
step: "COMMIT"
---

# T47 — Закрити витік приватних файлів: .gitignore, .dockerignore, резервна копія з WAL

Follow-up з рев'ю `_review/review-2026-12-25.md` (G8). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

*.xlsx у .gitignore; **/.env* і **/*.xlsx у .dockerignore; бекап у README через VACUUM INTO/.backup; чистку історії git не робимо.

## Acceptance criteria

— (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
