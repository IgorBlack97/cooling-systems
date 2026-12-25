---
id: T49
title: "Сесії й пароль: logout відкликає всі сесії, cookie продовжується й видаляється з Secure, CLI зміни пароля, ліміт двох акаунтів"
layer: "app"
deps: ["T12", "T26"]
blocks: []
acs: ["AC-04"]
files_hint: ["src/modules/auth/app/service.ts", "src/cli/accounts.ts", "src/app/_lib/session.ts", "deploy/README.md"]
owner: "Igor Black"
estimate: "M"
status: "done"
step: "COMMIT"
---

# T49 — Сесії й пароль: logout відкликає всі сесії, cookie продовжується й видаляється з Secure, CLI зміни пароля, ліміт двох акаунтів

Follow-up з рев'ю `_review/review-2026-12-25.md` (G10). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

accounts passwd <login>; відмова створити третій акаунт; logout → deleteSessionsOfAccount; cookie з новим Max-Age при активності; видалення __Host-session з Secure.

## Acceptance criteria

AC-04 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
