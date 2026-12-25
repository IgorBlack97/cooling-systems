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

## Перенесення залишків із таблиці

1. «Склад» → «Додати партію»: внесіть куплену кількість і ціну партії, як під час купівлі.
2. Якщо частину вже використано, натисніть «Залишок» і впишіть, скільки штук є насправді.
   Партія отримає позначку «виправлено вручну», куплена кількість і ціна не зміняться.
3. «Налаштування»: перевірте ціну грама, податок і комісію до першого замовлення.

Старі замовлення не переносяться: таблиця лишається для них довідкою.

## Тести

```bash
pnpm test                # без бази
pnpm db:migrate:test
pnpm test:integration    # потрібні pnpm build і pnpm db:up
pnpm exec playwright install chromium   # один раз
pnpm test:e2e            # проходи в браузері, потреби ті самі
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
