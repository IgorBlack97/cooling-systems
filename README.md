# cooling-crm

Локальна CRM. Потрібні Node 24, pnpm і запущений Docker.

## Перший запуск

```bash
pnpm install
cp .env.example .env   # впишіть власні паролі (лише літери й цифри)
pnpm db:up
pnpm build
pnpm start             # застосовує нові міграції, потім http://localhost:4888
```

Далі досить `pnpm start`, а після оновлення коду — `pnpm build && pnpm start`.
Контейнер бази стартує разом із Docker. Якщо база не відповідає 30 секунд або міграція
не вдалася, CRM не запускається, а причина видна в терміналі.

## Перенесення залишків із таблиці

1. «Склад» → «Додати партію»: внесіть куплену кількість і ціну партії, як під час купівлі.
   Для товару, який уже є, виберіть стан «Отримана, на складі». Типовий «Замовлена, в дорозі» — для оплаченого, який ще їде:
   впишіть його трек-номери, а коли приїде — натисніть «Отримано».
2. Якщо частину вже використано, відкрийте партію й впишіть у поле «Залишок», скільки штук є насправді.
   Партія отримає позначку «виправлено вручну», куплена кількість і ціна не зміняться.
3. «Налаштування»: перевірте ціну грама, податок і комісію до першого замовлення.

Засобів імпорту в CRM немає. Замовлення 2026 року перенесено з таблиці окремо, без справжніх дат, тому [статистика](docs/features/statistics/README.md) показує для них лише річні підсумки.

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

## Вхід

На цьому комп'ютері входу немає. На сервері потрібні логін і пароль, їх задають у налаштуваннях
застосунку Home Assistant: [DOCS.md](home-assistant/cooling_crm/DOCS.md).

## Застосунок Home Assistant

`Dockerfile` збирає CRM разом із MySQL, опис і налаштування лежать у `home-assistant/cooling_crm/`.
Перевірити збірку: `docker build -t cooling-crm . && docker/smoke.sh cooling-crm`

Пуш у `main` запускає тести, збирає образ і оголошує нову версію в гілці `home-assistant-app`.
Цю гілку повністю перезаписує GitHub Actions, вручну її не змінюють. Адреса для Home Assistant:
`https://github.com/IgorBlack97/cooling-systems#home-assistant-app`

## Дані

Локальні дані лежать у Docker volume `cooling-crm_db-data`. Їхніх резервних копій немає:
**`docker compose down -v` або видалення volume стирає все.**

Паролі з `.env` застосовуються лише під час створення volume. Зміна `.env` пізніше
не змінює пароль у базі.

Сервер, його резервні копії та перенесення даних: [docs/operations.md](docs/operations.md).
