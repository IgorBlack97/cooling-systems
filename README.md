# cooling-crm

Локальна CRM. Потрібні Node 24, pnpm і запущений Docker.

## Перший запуск

```bash
pnpm install
cp .env.example .env   # впишіть власні паролі (лише літери й цифри)
pnpm db:up
pnpm db:migrate
pnpm build
pnpm start             # http://localhost:4888
```

Далі досить `pnpm start`. Контейнер бази стартує разом із Docker.

## Тести

```bash
pnpm test                # без бази
pnpm db:migrate:test
pnpm test:integration    # потрібні pnpm build і pnpm db:up
```

## MySQL Workbench

| Поле | Значення |
|---|---|
| Hostname | `127.0.0.1` |
| Port | `3307` |
| Username | `cooling` |
| Password | `MYSQL_PASSWORD` з `.env` |
| Schema | `cooling_crm` |

## Дані

Дані лежать у Docker volume `cooling-crm_db-data`. Резервних копій немає:
**`docker compose down -v` або видалення volume стирає все.**

Паролі з `.env` застосовуються лише під час створення volume. Зміна `.env` пізніше
не змінює пароль у базі.
