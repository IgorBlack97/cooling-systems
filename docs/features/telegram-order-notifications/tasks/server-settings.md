---
id: T11
title: "Додати налаштування Telegram у застосунок Home Assistant і документацію"
layer: "wiring"
deps: ["T1", "T9", "T10", "T12"]
blocks: []
acs: ["AC-12", "AC-13", "AC-14"]
files_hint: ["home-assistant/cooling_crm/config.yaml", "home-assistant/cooling_crm/DOCS.md", "docker/run.mjs", ".env.example", "docs/operations.md", "docs/architecture-map.md"]
owner: "Igor Black"
estimate: "S"
context_budget: "M"
status: "blocked"
step: "dep T1 blocked"
---

# T11 — Додати налаштування Telegram у застосунок Home Assistant і документацію

## Place in the sequence

- **Blocked by:** T1 — Перевірити живим тестом редагування карток у справжній групі Telegram, T9 — Запустити цикл відправника з правилами ввімкнення, темпом і загальними збоями, T10 — Показати попередження про картки у списку замовлень, T12 — Перевірити NFR і наскрізні сценарії з підробленим Telegram · **Blocks:** — · **Wave:** 8.
- **Lane:** own lane.

## Why (user story)

> **As a** Власник
> **I want** вмикати сповіщення налаштуваннями сервера
> **So that** копія CRM не чіпала справжню групу
>
> — `spec.md §4, US-06, verbatim` · [повний текст](../spec.md)

Ця задача дає Власнику вмикач сповіщень на сервері.

## Inlined context

> Той самий образ і той самий контейнер Home Assistant, один екземпляр CRM. У налаштуваннях застосунку з'являються два необов'язкові поля: `telegram_bot_token` (тип `password`) і `telegram_chat_id`. `docker/run.mjs` передає їх лише процесу CRM; помилка в них не зупиняє запуск. Міграція тільки додає таблиці. Щоб вимкнути фічу, досить прибрати обидва поля й перезапустити застосунок. Контейнеру потрібен вихідний HTTPS до `api.telegram.org`.
>
> — `sad.md §7, verbatim` · [повний текст](../sad.md)

> | Ключ бота потрапляє в резервну копію Home Assistant | Low | Копія вже захищається як пароль ([operations](../../operations.md)); після витоку замінити ключ | Власник |
>
> — `sad.md §11, verbatim` · [повний текст](../sad.md)

> | Помилкове перше заповнення боту складно прибрати: свої повідомлення він видаляє лише 48 годин | Low | Спершу перевірити на тестовій групі | Власник |
>
> — `sad.md §11, verbatim` · [повний текст](../sad.md)

> - Ключ бота не потрапляє в git, журнал і базу. Потрібне security-рев'ю: новий секрет і передача даних у зовнішній сервіс.
>
> — `sad.md §2, verbatim` · [повний текст](../sad.md)

- Рішення розбиття (не з upstream): обидва поля необов'язкові (`password?`, `str?`); `readOptions()` не кидає помилку через них; `TELEGRAM_*` ідуть лише в `env` процесу CRM, не в `baseEnv`. `.env.example` пояснює, що локально їх не заповнюють.

**Fallback:** цього бракує або код суперечить: прочитай названий файл ([spec](../spec.md) · [sad](../sad.md) · [data-model](../data-model.md) · [adr](../adr/)) і дій за ним. Не вигадуй.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-12 — error

> **Given** налаштування Telegram на сервері відсутні або неправильні
> **When** Власник відкриває CRM і працює із замовленнями
> **Then** CRM працює як завжди; коли налаштувань немає, попередження немає, а коли вони неправильні, Власник одразу, без 15 хвилин з AC-10, бачить причину у списку замовлень; після виправлення пропущене надсилається без звуку
>
> — `spec.md §5, AC-12, verbatim` · [повний текст](../spec.md)

### AC-13 — authorization

> **Given** CRM на комп'ютері Власника працює з копією серверних даних
> **When** у ній створюють або змінюють замовлення
> **Then** у Групу замовлень нічого не надсилається і жодна картка не змінюється
>
> — `spec.md §5, AC-13, verbatim` · [повний текст](../spec.md)

### AC-14 — authorization

> **Given** Підрядник або інший учасник читає Групу замовлень
> **When** пише чи реагує в групі, намагаючись щось змінити
> **Then** замовлення й картки не змінюються: керувати ними можна лише в CRM після входу
>
> — `spec.md §5, AC-14, verbatim` · [повний текст](../spec.md)

## Checklist

- [ ] Два поля в `schema` у `config.yaml`
- [ ] Передати їх у `docker/run.mjs`
- [ ] Розділ у `DOCS.md`: бот, приватна група, спершу тестова група, вимкнення, заміна ключа
- [ ] Оновити `docs/operations.md` і `docs/architecture-map.md` (нові зовнішній виклик і фонова задача)
- [ ] `docker build` і `docker/smoke.sh`

## Edge cases

| Case | Behaviour |
|---|---|
| Обох полів немає | Застосунок стартує, сповіщення вимкнені |
| Заповнене лише одне | Застосунок стартує, CRM показує причину |
| Учасник пише в групу | CRM нічого не читає з Telegram |

## Definition of Done

- [ ] `docker/smoke.sh` проходить без обох полів і з хибними; DOCS.md пояснює бота, групу, вимкнення й заміну ключа.
- [ ] every Hard Rule inlined above still holds
- [ ] `pnpm lint`, `pnpm test` і `pnpm build` чисті
