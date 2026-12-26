---
status: Accepted
owner: "Igor Black"
reviewers: []
updated_at: "2026-12-26"
feature_size: "M"
ticket: ""
---

# 0004 — Publish the CRM as a Home Assistant app behind Cloudflare Access

- **Status:** Accepted; перевірку доступу замінив [[0005-sign-in-with-a-login-and-password]]
- **Date:** 2026-12-26
- **Deciders:** Igor Black

## Context

CRM має бути доступна в інтернеті без увімкненого комп'ютера Власника. У Власника вже є домен у Cloudflare і домашній сервер із Home Assistant OS (x86-64), на якому працює застосунок Cloudflared. Входу в CRM немає, а в ній є імена й телефони клієнтів.

## Decision drivers

- Без окремої плати за базу й хостинг.
- MySQL 8.4 і транзакції з `SELECT ... FOR UPDATE` лишаються як є ([[0003-use-plain-sql-on-a-dedicated-mysql-container]]).
- Помилка в налаштуваннях Cloudflare не повинна відкрити дані.

## Considered options

1. **Застосунок Home Assistant із MySQL усередині** за Cloudflare Tunnel і Access.
2. **Cloudflare Workers + Hyperdrive** з базою вдома або в платного провайдера.
3. **Cloudflare Workers + D1** — заміна MySQL на SQLite.

## Decision outcome

**Chosen:** Option 1. Один образ містить CRM, MySQL і `dbmate`; `docker/run.mjs` запускає базу, міграції та CRM. Дані лежать у `/data`. Кожен запит перевіряє `src/proxy.ts`: адреса, підпис Access (`Cf-Access-Jwt-Assertion`) і пошта зі списку в налаштуваннях застосунку. Локальний запуск (`pnpm dev`, `pnpm start`) не змінюється.

## Consequences

**Positive**
- Копія Home Assistant містить і CRM, і її дані.
- База не видна поза контейнером; пароль новий на кожен запуск і ніде не зберігається.

**Negative**
- Без домашнього сервера чи інтернету CRM недоступна.
- Під час копії та оновлення CRM ненадовго зупиняється.
- Якщо сервер не може отримати ключі Cloudflare, CRM відмовляє всім.

**Neutral**
- Нову пошту треба додати і в Access, і в налаштування застосунку.

## Links

- Map: [[../architecture-map.md]]
- App: `home-assistant/cooling_crm/`
