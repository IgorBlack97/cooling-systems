---
status: Draft
owner: "Igor Black"
reviewers: ["Tech Lead"]
updated_at: "2027-01-02"
feature_size: "M"
---

# Test plan — cooling-crm

Локальна CRM для одного Власника: партії запчастин, замовлення з розрахунком, залишки та борг підряднику. План прив'язує кожен критерій приймання зі spec.md §5 до щонайменше одного тесту.

## Levels

| Level | Scope | Strategy |
|---|---|---|
| unit | Чиста логіка: розрахунки, перевірка полів, правила станів | У пам'яті, без бази |
| integration | Серверні дії та запити модуля проти справжньої бази; захист доступу проти запущеного застосунку | Тестова база, очищення перед кожним тестом |
| e2e-through-UI | Один прохід через справжній інтерфейс на кожну з 11 історій (рішення Власника 2026-12-25) | Зібраний застосунок на тестовій базі, дії в браузері |
| load | Числові вимоги зі spec.md §6 | Інструмент, що вже є в репозиторії, або, наприклад, k6 чи Locust |

- contract: <!-- N/A: окремого API між двома сторонами немає, є лише серверні дії одного застосунку -->
- e2e без інтерфейсу: не окремий рівень, усі наскрізні проходи йдуть через інтерфейс.
- component, visual-regression: <!-- N/A: поведінку екранів перевіряють e2e-through-UI, еталонних зображень немає -->

## AC coverage

Для AC-01–AC-29 назви тестів без `US-` описують намір: справжні тести шукайте за номером критерію в назві, наприклад `(AC-05)`.

| AC (spec.md §5) | Test name (intent-based) | Level | Expected outcome |
|---|---|---|---|
| AC-01 | `unit price is derived from the total price` | unit | 5213,00 за 40 штук показує 130,33 |
| AC-01 | `new batch is stored with a full remaining stock` | integration | партія збережена із залишком 40 |
| AC-01 | `US-01 owner adds a batch and sees it in stock` | e2e-through-UI | партія з'являється на складі з ціною 130,33 |
| AC-02 | `the price entered last stays and the other one follows` | unit | зміна ціни чи кількості оновлює пов'язану ціну |
| AC-03 | `batch with invalid fields is rejected` | unit + integration | нічого не збережено, пояснення біля кожного поля |
| AC-04 | `batch status follows the remaining stock` | unit | 0 дає «використана», інакше «активна» |
| AC-04 | `stock view shows remaining per batch and per kind` | integration | 40 мінус 13 дає 27, сума по кожному з п'яти видів |
| AC-04 | `US-02 owner sees remaining stock after an order` | e2e-through-UI | залишок партії та виду на екрані правильний |
| AC-05 | `untouched batch can be edited or deleted` | integration | нові значення збережені або партії немає; залишок дорівнює кількості, виправлення знято |
| AC-05 | `US-03 owner fixes a wrong batch and corrects its stock` | e2e-through-UI | партія змінена, залишок виправлений, позначка видна |
| AC-06 | `batch with taken units cannot be changed or deleted` | integration | відмова з кількістю взятих штук, партія без змін; назву змінити можна, у замовленні лишається стара |
| AC-06 | `US-03 owner renames a batch that an order took from` | e2e-through-UI | нова назва на складі, залишок той самий |
| AC-07 | `order amounts are calculated from parts and rates` | unit | 792,00 / 1488,00 / 696,00 / 596,00 |
| AC-07 | `created order takes units from the chosen batches` | integration | замовлення «прийняте», залишки зменшені |
| AC-07 | `US-04 owner creates an order and sees the calculation` | e2e-through-UI | ті самі чотири суми у формі та в списку |
| AC-08 | `parts from two batches are priced and deducted separately` | unit + integration | собівартість із цін обох партій, комісія за два комплекти, обидва залишки зменшені |
| AC-09 | `order with missing or negative fields is rejected` | unit + integration | нічого не збережено й не списано, пояснення біля кожного поля |
| AC-10 | `taking more than the remaining stock is rejected` | integration | відмова з доступною кількістю, залишки без змін |
| AC-10 | `two simultaneous orders cannot overdraw a batch` | integration | одне замовлення збережене, друге отримує відмову, залишок не від'ємний |
| AC-11 | `duplicate TTN needs confirmation on create and on edit` | integration | без підтвердження не збережено; названо номер і стан замовлення |
| AC-12 | `tax exemption zeroes tax and restores the order rate` | unit + integration | податок 0 з позначкою, попередня ставка після зняття, своя ставка зберігається |
| AC-13 | `manual contractor amount overrides the automatic one` | unit + integration | збережено 300,00, у борг іде 300,00, автоматичне значення поруч |
| AC-13 | `US-05 owner overrides the contractor amount` | e2e-through-UI | позначка «вручну», обидва значення видні, борг враховує ручне |
| AC-14 | `manual amount survives order edits and can be reset` | unit + integration | ручна сума лишається, автоматична оновлюється, повернення однією дією |
| AC-15 | `owner fee above margin gives a negative amount that can be kept or replaced` | unit + integration | −40,00 з попередженням; зберігається як є або будь-яке своє значення, зокрема 0 |
| AC-16 | `edited order recalculates from its own saved rates and adjusts stock by the difference` | integration | поточні налаштування не підставляються, залишки змінені лише на різницю |
| AC-16 | `US-06 owner marks an order done and edits it` | e2e-through-UI | стан і дані оновлені, видно саме збережені значення |
| AC-17 | `paid order refuses amount changes and allows contact fields` | unit + integration | суми й склад не змінюються; ТТН, клієнт, коментар і стан змінюються |
| AC-18 | `cancelled order zeroes amounts and returns parts` | integration | суми 0, штуки в тих самих партіях, поза боргом |
| AC-18 | `US-07 owner cancels one order and deletes another` | e2e-through-UI | скасоване в списку з нулями, видалене лише під відбором «Видалені» |
| AC-19 | `cancelled order refuses any change` | unit + integration | відмова з правилом; можна лише переглянути чи видалити |
| AC-20 | `deleted order is hidden, returns parts once and stays viewable` | integration | поза списком, боргом і перевіркою ТТН; скасоване не повертає штуки вдруге |
| AC-21 | `debt sums unpaid live orders and follows the paid mark` | integration | 856,00 стає 260,00 і повертається після зняття позначки |
| AC-21 | `US-08 owner marks an order paid and sees the debt drop` | e2e-through-UI | борг на екрані оновлюється одразу |
| AC-22 | `changed settings affect only new orders` | integration | старе замовлення без змін, нова форма отримує нові ставки |
| AC-22 | `US-09 owner changes rates and opens a new and an old order` | e2e-through-UI | нова форма з новими ставками, старе замовлення зі старими |
| AC-23 | `settings outside the allowed range are rejected` | unit + integration | не збережено, пояснено межі |
| AC-24 | `orders are searched and filtered` | integration | частина ТТН чи імені, стан і виплата дають лише відповідні; порожній результат порожній |
| AC-24 | `US-10 owner finds an order and sees the empty message` | e2e-through-UI | знайдене замовлення видно; без збігів є повідомлення |
| AC-25 | `request with a foreign host is refused` | integration | відмова, даних у відповіді немає |
| AC-25 | `app is not reachable on a non-loopback address` | integration | з'єднання з мережевою адресою комп'ютера не встановлюється |
| AC-26 | `order saves with only the required fields` | unit + integration | збережено без необов'язкових полів і запчастин; джерело лише зі списку |
| AC-27 | `cancelling or deleting a paid order removes it from totals` | integration | виплачена сума ніде не врахована, борг за іншими без змін |
| AC-28 | `manual stock correction changes only the remaining stock` | integration | залишок 10, «активна», +10; далі штуки рахуються від нього |
| AC-29 | `empty, fractional or negative stock is rejected` | unit + integration | не збережено, пояснено: ціле число від 0 |
| AC-30 | `a preset is created, changed and deleted`, `an invalid preset is not stored`, `US-11 owner creates a preset and fills an order from it` | unit + integration + e2e | список шаблонів оновлений; неправильний шаблон не збережений, пояснення біля поля |
| AC-31 | `takes parts from the oldest batches first and skips empty ones` | unit | 2 кулери зі старшої партії, 1 з новішої |
| AC-32 | `takes what is left and reports the rest` | unit | підставлено наявне, названо, чого бракує |
| AC-33 | `a new kit count refills only what was not edited` | unit + e2e | вага й запчастини перераховані, змінене вручну лишилося |
| AC-34 | `extra spending is part of the cost`, `stores the extra spending as part of the cost`, `extra spending changes the calculation and is shown again after saving` | unit + integration + e2e | собівартість більша на цю суму, порожнє поле — 0 |
| AC-35 | `tells who did what to an order and when` | unit + integration + e2e | кожна дія має автора, час і зміни; порожня чи відхилена дія не записана |
| AC-36 | `offers nothing of a written-off batch`, `takes nothing more from a written-off batch`, `US-03 owner writes a batch off and puts it back` | unit + integration + e2e | партії немає у виборі й підсумках, сервер відмовляє взяти з неї; після повернення залишок той самий |
| AC-37 | `the history tells what the owner did to a batch`, `a batch tells which orders took its units and gave them back`, `US-03 owner sees in a batch which order took from it` | unit + integration + e2e | кожна зміна має автора, час і кількість; посилання відкриває замовлення; порожня чи відхилена дія не записана |
| AC-38 | `offers nothing of a batch that is still on the way`, `takes nothing from a batch that is still on the way`, `an ordered batch waits until it is received, once`, `US-01 owner adds an ordered batch and receives it` | unit + integration + e2e | до отримання партії немає у виборі й у «разом», сервер відмовляє взяти з неї |
| AC-39 | `values the remaining units without rounding the price of one`, `US-01 owner adds an ordered batch and receives it` | unit + e2e | суми на складі, в дорозі й разом сходяться |
| AC-40 | `keeps the tracking numbers that were filled in, each once`, `leads the purchase %j to a page that knows it`, `tracking numbers are stored in order and can change while orders hold the units`, `US-01 owner adds an ordered batch and receives it` | unit + integration + e2e | кілька номерів збережені, посилання ведуть на перевізника або 17TRACK |

## Edge cases / error paths

Помилкові та заборонні критерії мають власні рядки вище (AC-03, 06, 09, 10, 11, 15, 17, 19, 23, 25, 29). Додаткові випадки:

| Case | Level | Expected outcome |
|---|---|---|
| Подвійна відправка тієї самої форми | integration | одне замовлення, запчастини списані один раз, обидві відповіді успішні |
| Два замовлення з перетином партій у різному порядку | integration | обидва завершуються без взаємного блокування |
| Помилка посеред збереження замовлення | integration | ні замовлення, ні списання не лишилося |
| Дія над замовленням, скасованим чи видаленим в іншому вікні | integration | відмова з поясненням, дані без змін |
| База недоступна | e2e-through-UI | пояснення несправності з кнопкою повтору; введені у форму дані не зникають |
| Сесія на сервері закінчилась під час введення | e2e-through-UI | названо причину; після входу в новій вкладці введене зберігається |
| Відмова чи збій у довгій панелі на телефоні | e2e-through-UI | курсор у неправильному полі або видно повідомлення |
| Перехід клавішею Tab у панелі на малому екрані | e2e-through-UI | кнопки не закривають активне поле |
| Дуже довге значення в історії партії | e2e-through-UI | панель не ширша за екран |
| ТТН із нерозривними пробілами | integration | повтор і пошук знаходять замовлення |
| Скрипт у коментарі чи імені клієнта | e2e-through-UI | показаний як текст, нічого не виконується |
| Округлення: ціна за штуку з довгим дробом, кілька штук | unit | округлюється лише сума замовлення; розбіжність не більше 0,01 |
| Видалення партії після повернення всіх штук | integration | старе скасоване замовлення показує копію даних партії |
| Дата замовлення біля межі доби | integration | показана в часовому поясі комп'ютера без зсуву |

## Test data

- Seed strategy: фабрики з data-model.md: `makeBatch`, `makeOrder`, `makeOrderPart`. Лише вигадані дані.
- Integration dependency: справжня тестова база (ім'я закінчується на `_test`), не підміна. У CI вона створюється на один запуск і знищується. Локально це постійна тестова база в тому самому контейнері, що й робоча: так уже влаштовано репозиторій, тому окремий одноразовий контейнер не додається.
- Cleanup boundary: per-test. Перед кожним тестом очищаються замовлення, їх запчастини, партії, історії, шаблони й картки Telegram, стан відправника скидається, а налаштування повертаються до 0,60 / 7 / 100.
- Тести з базою, зокрема браузерні, виконуються послідовно, бо база спільна.

## NFR validation (load)

Набір для вимірювань: 2000 вигаданих замовлень у тестовій базі.

- Збереження p95 ≤ 1000 мс → 20 послідовних збережень замовлення та 20 партії на комп'ютері Власника; p95 кожної серії ≤ 1000 мс.
- Відкриття списку та складу p95 ≤ 1500 мс → 20 послідовних відкриттів кожної сторінки; p95 ≤ 1500 мс.
- Throughput ≥ 1 збереження/с → 1 збереження за секунду протягом 60 с; помилок 0.
- Availability 99% не навантажується: це спостереження Власника за січень 2027.
- Точність і «0 від'ємних залишків» перевіряються unit та integration тестами вище.

## CI placement

- On every PR: unit, integration, e2e-through-UI (CI вже піднімає для запуску власну базу).
- Pre-release: load на комп'ютері Власника, результати записуються у звіті задачі T20.
