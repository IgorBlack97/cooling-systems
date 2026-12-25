---
id: T57
title: "Вхід: не блокувати після 9 невдач + успіху, чистити прострочені блоки, не пережити зміну пароля"
layer: "app"
deps: ["T43", "T49"]
blocks: []
acs: ["AC-03", "AC-04"]
files_hint: ["src/modules/auth", "tests/auth.test.ts"]
owner: "Igor Black"
estimate: "M"
status: "done"
step: "COMMIT"
---

# T57 — Вхід: не блокувати після 9 невдач + успіху, чистити прострочені блоки, не пережити зміну пароля

Follow-up з повторного рев'ю `_review/review-2026-12-25-r2.md` (R6). Джерело знахідок і точні `file:line` — у цьому файлі рев'ю.

## Definition of Done

Успішна спроба знімає блок, поставлений паралельною резервацією; прострочені login_locks прибираються; перед insertSession у транзакції звіряється passwordHash; тести на 9+1 паралельних і на passwd під час входу.

## Acceptance criteria

AC-03, AC-04 (див. spec §5; для AC без змін — лише відновлення відповідності тексту).
