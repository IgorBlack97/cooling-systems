---
id: T48
title: "Додати заголовки безпеки й прибрати X-Powered-By"
layer: "infra"
deps: ["T26"]
blocks: []
acs: []
files_hint: ["next.config.ts", "tests"]
owner: "Igor Black"
estimate: "S"
status: "done"
step: "COMMIT"
---

# T48 — Додати заголовки безпеки й прибрати X-Powered-By

Follow-up з рев'ю `_review/review-2026-12-25.md` (G9). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

headers() із CSP, frame-ancestors, nosniff, Referrer-Policy, HSTS; poweredByHeader:false; тест на заголовки.

## Acceptance criteria

— (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
