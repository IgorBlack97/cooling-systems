---
status: Draft
owner: "Igor Black"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-24"
feature_size: "XL"
---

# Test plan — cooling-systems

Кожен критерій приймання зі `spec.md` §5 прив'язаний до іменованих тестів. План пишеться до тестів: `implement` читає цю мапу й створює червоні тести саме на зазначених рівнях. Рівні для кожної групи AC підтверджені Власником 2026-12-24.

Назви тестів, рівні й заголовки лишаються англійською; пояснення — українською.

## Levels

| Level | Scope | Strategy (generic — no tool names) |
|---|---|---|
| Unit | Чисті правила шару `domain`: FIFO за партіями, розбиття між партіями, прибуток із коефіцієнтом, округлення до копійки, виплата мінус 100 грн, переходи станів, валідація сум і кількостей | У пам'яті, без бази й без мережі; час задається параметром, не годинником системи |
| Integration | Сценарії шару `app` разом з `infra` на справжній тимчасовій базі: списання й повернення партій, баланс Батька, автентифікація, перенесення, довідники | Окремий тимчасовий файл бази того самого типу, що й у роботі, з прогоном усіх міграцій; мок бази заборонено |
| Contract | Межа між двома учасниками з погодженою формою (API чи подія) | <!-- N/A: публічного API й подій немає; сторінки викликають шар `app` напряму (`contracts/api-sync-report.md`, ADR-0001) --> |
| E2E | Наскрізний потік без інтерфейсу | <!-- N/A: усі користувацькі потоки проходять через інтерфейс, див. E2E-through-UI; перенесення з Excel покрито рівнем integration --> |
| Load | Перевірка числових NFR (p95 затримки) | Інструмент навантаження, що вже є в репозиторії, або, наприклад, k6 чи Locust; див. розділ NFR validation |
| Component | Компонент інтерфейсу ізольовано: стани з `screens.md` (default, loading, empty, error, success, validation) | Рендер у компонентному стенді; перевірка виводу й взаємодії без запуску всього застосунку |
| Visual-regression | Знімок екрана SCR-01…SCR-11 проти затвердженого еталона | Знімок на двох ширинах, 360 px і 1 280 px; відмова при непередбаченій різниці; еталон оновлюється свідомо |
| E2E-through-UI | Користувацький потік US-xx через справжній інтерфейс на зібраному застосунку | Запуск зібраного застосунку на тимчасовій базі, сценарій береться з `ux-flows.md` |

Рівні component і visual-regression не входили до вибору Власника для груп AC; вони застосовуються лише до NFR «Адаптивність» (див. NFR validation) і лишаються за `implement`, якщо в репозиторії з'явиться відповідний стенд (відкрите питання в handoff).

## AC coverage

Скорочення рівнів у колонці Level: `unit`, `integration`, `e2e-through-UI`. Рядок з кількома рівнями означає окремий тест на кожному.

### Група A — вхід і права (US-01)

| AC (spec.md §5) | Test name (intent-based) | Level | Expected outcome |
|---|---|---|---|
| AC-01 happy path | user with valid credentials sees dashboard and all sections | integration + e2e-through-UI | вхід приймається, показано панель і всі розділи |
| AC-02 authorization | stranger gets login page and no data on any data page | integration + e2e-through-UI | дані не показуються, пропонується лише вхід, відповідь однакова для наявного й відсутнього запису |
| AC-03 error | tenth failed login in 15 minutes locks the account for 15 minutes | unit + integration | відмова без підказки, що саме невірне; вхід у цей акаунт заблоковано на 15 хвилин |
| AC-04 domain invariant | both accounts can perform every action identically | integration | будь-яка дія (створити замовлення, відмітити виплату) доступна обом однаково; третій акаунт створити не можна, пароль змінює Власник командою `accounts passwd`, усі сесії цього акаунта закінчуються |

### Група B — склад, партії, FIFO (US-02, US-03)

| AC (spec.md §5) | Test name (intent-based) | Level | Expected outcome |
|---|---|---|---|
| AC-05 happy path | adding 20 coolers at 85 UAH creates a batch and raises invested sum by 1700 UAH | unit + integration + e2e-through-UI | нова партія із залишком 20 і датою закупівлі; залишок компонента й сума закуплено зросли на 1 700 грн |
| AC-06 error | batch with non-positive or fractional quantity or negative price is rejected | unit + integration | збереження заблоковано, пояснення про ціле число більше нуля й невід'ємну ціну |
| AC-07 domain invariant | lowering batch initial quantity below already consumed is rejected | unit + integration | зміну заблоковано, пояснення, що залишок партії не може бути від'ємним |
| AC-08 happy path | order for 3 coolers takes 2 from older batch and 1 from newer and costs 265 UAH | unit + integration + e2e-through-UI | собівартість кулерів 265 грн, залишки обох партій зменшені, номер = найбільший виданий + 1 |
| AC-09 error | order without source, sale amount or kit composition is rejected naming the field | unit + integration | збереження заблоковано, названо порожнє поле |
| AC-10 domain invariant | kit needing 3 power supplies with 2 in stock is rejected with shortage count | unit + integration | замовлення заблоковано, показано, скільки штук бракує |
| AC-11 happy path | manually chosen non-oldest batch is accepted and priced by that batch | unit + integration | вибір прийнято, собівартість за обраною партією |
| AC-12 cross-context | exhausted batch is not offered and shortage is suggested from another batch | unit + integration | вичерпану партію не запропоновано, підказано добрати 2 штуки з партії із залишком |
| AC-21 domain invariant | editing or cancelling an unshipped order returns stock to the same batches and reallocates | unit + integration | компоненти повернуті в ті самі партії, новий склад розподілено за FIFO заново, собівартість і прибуток перераховані |
| AC-58 domain invariant | batch ever consumed cannot change price or date and cannot be deleted | unit + integration | дію заблоковано з поясненням; для перенесеної партії «списано» = початкова мінус залишок |
| AC-59 happy path | never-consumed batch can change price or date and be deleted | unit + integration | нова ціна чи дата збережені, сума закуплено й порядок FIFO перераховані, видалення дозволено |
| AC-60 domain invariant | oldest batch is offered first by purchase date then by entry order | unit | першою пропонується партія з ранішою датою закупівлі, за однакових дат — внесена раніше |
| AC-65 domain invariant | cancelled order number is never issued again | unit + integration | нове замовлення отримує номер більший за найбільший виданий раніше |
| AC-68 domain invariant | changing cooler count from 3 to 4 reallocates by FIFO and resets manual batch pick | unit + integration + e2e-through-UI | собівартість кулерів 360 грн, ручний вибір скинуто, Власник може обрати знову |
| AC-75 error | sale amount that is not a number, negative or has over two decimals is rejected | unit + integration | збереження заблоковано, пояснення про число не менше нуля з точністю до копійки; нуль дозволено |

### Група C — гроші, комплекти, виплати, баланс (US-04…US-08, US-12, US-13)

| AC (spec.md §5) | Test name (intent-based) | Level | Expected outcome |
|---|---|---|---|
| AC-14 happy path | preset fills kit, print cost is 72 UAH and 4-cooler order is saved | unit + integration + e2e-through-UI | поля комплекту з пресета, вартість друку 72 грн, замовлення з 4 кулерами збережено |
| AC-15 error | print weight that is not a number, negative or over one decimal is rejected | unit + integration | збереження заблоковано, пояснення про вагу з точністю до 0,1 г |
| AC-16 domain invariant | editing a preset does not change orders already created from it | integration | створене замовлення лишається зі збереженим складом |
| AC-17 happy path | order with sale 1700, cost 800 and factor 0.93 shows net profit 781 UAH | unit + e2e-through-UI | чистий прибуток 781 грн |
| AC-18 domain invariant | net profit rounds half up to the kopeck | unit | 1 234,56 грн × 0,93 = 1 148,14 грн, без дробових копійок |
| AC-19 domain invariant | no-tax flag gives profit 900 UAH and is stored on the order | unit + integration | прибуток 900 грн, на замовленні збережено, що податок не враховано |
| AC-25 happy path | marking a paid order's payout as given shows 681 UAH and lowers the owed sum | unit + integration + e2e-through-UI | виплата 681 грн, статус «віддано», сума, що належить татові, зменшена на 681 грн |
| AC-26 domain invariant | payout is zero with a warning when order profit is under 100 UAH | unit + e2e-through-UI | виплата 0 грн, попередження, що прибуток менший за 100 грн |
| AC-27 cross-context | payout of an unpaid order is shown as expected, not as owed | unit + integration | виплата не входить у суму, що належить, показана окремо як очікувана |
| AC-28 happy path | father sees the same owed sum and payout statuses as the owner | integration + e2e-through-UI | однакова сума й статуси в обох акаунтах |
| AC-29 happy path | cancelling a shipped order returns components to same batches and zeroes profit and payout | unit + integration + e2e-through-UI | стан «скасовано», компоненти повернуті, прибуток і виплата нуль, номер не видається повторно |
| AC-32 domain invariant | cancelling an order with a given payout voids it and shows father's debt | unit + integration + e2e-through-UI | виплату анульовано, баланс зменшено на 681 грн, від'ємний баланс показано як борг Батька |
| AC-33 happy path | loss of a cancelled order is stored, editable and excluded from payout and balance | integration | збиток 150 грн на картці, змінюваний, не враховується у виплаті й балансі |
| AC-47 happy path | changing tax factor to 0.92 affects only new orders | unit + integration | нові замовлення за 0,92, старі лишаються з 0,93 |
| AC-48 error | tax factor not above zero, above one or with over two decimals is rejected | unit + integration | збереження заблоковано, пояснення про допустимий діапазон і два знаки |
| AC-49 domain invariant | changing print price per gram does not change cost of existing orders | unit + integration | нові замовлення за 0,70 грн, вартість друку створених не змінилась |
| AC-50 cross-context | debt of 681 UAH is auto-offset against a new 781 UAH payout | unit + integration + e2e-through-UI | сума, що ще належить Батькові, 100 грн, без окремої дії «борг повернуто» |
| AC-54 domain invariant | removing paid mark keeps the given payout as a separate balance row | unit + integration + e2e-through-UI | оплата «не оплачено», виплата «не віддано» й не належить, 681 грн окремим рядком |
| AC-57 domain invariant | lowering sale amount of a paid order with a given payout adds a 186 UAH adjustment row | unit + integration | прибуток 595 грн, виплата 495 грн, різниця 186 грн окремим рядком, віддана виплата не змінена мовчки |
| AC-61 domain invariant | print cost for 120.5 g at 0.65 UAH rounds half up to 78.33 UAH | unit | 7 832,5 коп округлено до 7 833 коп |
| AC-67 domain invariant | editing a shipped order's sale amount, TTN and client name recalculates profit and payout only | unit + integration | прибуток 595 грн, виплата 495 грн; склад, вага друку й собівартість без змін; «без податку» і джерело змінюються за правилом; для перенесеного замовлення зміну суми чи «без податку» відхилено з поясненням, а форма показує збережені прибуток і виплату |
| AC-69 error | marking payout as given on an unpaid order is rejected | unit + integration | дію заблоковано, пояснення, що виплата належить лише коли замовлення оплачено |
| AC-70 domain invariant | removing the given mark returns payout to owed | unit + integration | виплата «не віддано» й знову входить у суму, що належить |
| AC-71 domain invariant | paying again after un-paying marks the payout not given and nets the earlier amount to zero | unit + integration + e2e-through-UI | виплата «не віддано», віддана раніше сума зарахована, залишок за виплатою 0 грн |
| AC-76 error | print price per gram that is not a number, negative or over two decimals is rejected | unit + integration | збереження заблоковано, пояснення про число не менше нуля з точністю до копійки |

### Група D — статуси, панель, перенесення, довідники (US-06, US-09, US-10, US-13, US-14)

| AC (spec.md §5) | Test name (intent-based) | Level | Expected outcome |
|---|---|---|---|
| AC-20 happy path | shipping a cash-on-delivery order stores TTN and leaves payment unpaid | unit + integration | ТТН збережено, доставка «відправлено», оплата «не оплачено» |
| AC-22 domain invariant | shipped order rejects kit or print weight change | unit + integration | зміну заблоковано, пояснення, що лишається скасування |
| AC-23 happy path | two orders may share the same TTN and both are found by it | integration | обидва замовлення прийняті з однаковою ТТН і показані за нею |
| AC-24 error | marking received before shipped is rejected | unit + integration | дію заблоковано, пояснення, що спершу має бути відправлено |
| AC-34 happy path | dashboard shows stock per component, total invested and total sold with paid line | integration | залишки, закуплено (усі партії), продано (без скасованих) і окремий рядок «з них оплачено» |
| AC-35 domain invariant | kits-buildable count names the limiting component | unit | для пресета 2 комплекти, обмежує блок живлення |
| AC-36 happy path | component at or below its threshold appears in running-out list, no threshold means never listed | unit + integration | блок живлення з порогом 3 і залишком 2 у списку; компонент без порога не потрапляє |
| AC-37 cross-context | cancelled order is excluded from sold sum and its loss is hidden on the dashboard | integration | скасоване не входить у суму продано, збиток на панелі не показано |
| AC-38 error | threshold that is not an integer not less than zero is rejected | unit + integration | збереження заблоковано, пояснення про ціле число не менше нуля |
| AC-39 happy path | one-time import reports counts and sums equal to the whole spreadsheet | integration | звіт: кількість замовлень, суми продажу й собівартості, невіддане Батькові збігаються зі значеннями таблиці; нові замовлення лише після завершення |
| AC-40 domain invariant | imported order keeps stored cost and factor 0.91 without recalculation | unit + integration | збережені значення показані без перерахунку за FIFO і 0,93 |
| AC-41 error | ambiguous row goes to the owner's pending list and import does not complete | integration | рядок у списку очікування звіту, перенесення не завершується, після рішень усі рядки перенесені за один запуск зі збереженням номерів |
| AC-42 cross-context | new order after import allocates from imported batches by FIFO | integration | компоненти беруться з перенесених партій за FIFO |
| AC-51 domain invariant | imported shipped order can be marked paid and given without recalculation | unit + integration | нові статуси збережені, собівартість, коефіцієнт і виплата 500 грн як перенесено |
| AC-52 error | cancelling or changing kit of an imported order is rejected, shipping and marks allowed | unit + integration | дію заблоковано з поясненням про відсутність прив'язки до партій; відправлення й відмітки дозволені |
| AC-53 cross-context | owed sum includes imported 500 UAH payout as stored | integration | сума включає 500 грн без перерахунку |
| AC-55 domain invariant | reverting shipped to not shipped keeps TTN and makes order editable and cancellable | unit + integration | ТТН збережено, замовлення знову редагується й скасовується з поверненням у ті самі партії |
| AC-56 error | received order rejects removal of shipped or paid marks | unit + integration | дію заблоковано, пояснення, що для отриманого такі відмітки не знімаються |
| AC-62 happy path | new preset, order source and store are saved and offered in new orders and batches | integration | записи збережені й запропоновані у виборі |
| AC-63 error | empty or duplicate directory name among active records is rejected | unit + integration | збереження заблоковано, пояснення про непорожню й унікальну назву |
| AC-64 domain invariant | used record is archived not deleted and old orders keep its name | unit + integration | запис архівований, не пропонується в нових, видалення заблоковано з поясненням; пресет видаляється завжди; форми редагування пропонують лише активні записи й поточний |
| AC-66 domain invariant | component with stock equal to its threshold is listed as running out | unit | рівність порогу потрапляє у список «закінчується» |
| AC-72 happy path | shipped and received marks are accepted without TTN | unit + integration | обидві відмітки прийняті без ТТН |
| AC-73 error | archiving a component with stock or inside an active preset is rejected | unit + integration | архівування заблоковано, пояснення про нульовий залишок і прибрання з пресетів |
| AC-74 domain invariant | renaming a used record shows the new name everywhere including old orders | integration | нова назва скрізь, у старих замовленнях і партіях також |

### Виключені критерії

AC-13, AC-30, AC-31, AC-43 вилучені, AC-44, AC-45, AC-46 відкладені рішенням Власника 2026-12-24 (`spec.md` §3, §5). Тестів на них немає. Коли резервну копію візьмуть у роботу, її AC додаються сюди новим проходом `plan-tests`.

## Edge cases / error paths

Окремі від рядків AC граничні й збійні випадки; у кожного названо очікуваний результат.

- Час блокування входу: 9-та невдала спроба не блокує, 10-та блокує; спроба рівно за 15 хвилин від початку вікна рахується за правилом вікна → очікується: блок лише на 10-й у межах вікна, після 15 хвилин вхід знову дозволений.
- Невдачі, розтягнуті в часі (дев'ять, пауза 14,5 хв, десята) → очікується: блок від десятої невдачі ще на 15 хвилин (AC-03).
- Дев'ять хибних і одна правильна спроба паралельно → очікується: правильна проходить, блоку немає; десять хибних паралельно → блок.
- Пароль змінено, поки інший вхід перевіряв старий → очікується: той вхід сесії не отримує (AC-04).
- Прострочений блок, також невідомого логіна → очікується: прибирається наступною спробою входу.
- Виплата віддана, борг заліковано новою оплатою → очікується: екран показує «віддано X, лишилось Y», «Віддати решту» віддає лише лишок, а після повної виплати кнопка й «ще належить» зникають (AC-71, AC-25).
- «Зняти відмітку» після повторної оплати (AC-54, AC-71) → очікується: віднімається лише остання відмітка, раніше віддана сума лишається (AC-70).
- Імпорт: рішення з опечаткою (скіп-прапорець не `true`, невідомий ключ, неіснуючий блок) → очікується: відмова за назвою до перенесення; пропущені за рішенням рядки названо у звіті (AC-39, AC-41).
- Партія зі списанням рівно на весь залишок → очікується: партія вичерпана й не пропонується (AC-12), але її ціну й дату змінювати не можна (AC-58).
- Замовлення на кількість, що рівно дорівнює сумарному залишку всіх партій → очікується: приймається, всі партії нуль.
- Замовлення на кількість на одиницю більшу за сумарний залишок → очікується: блок із зазначенням, що бракує 1 (AC-10).
- Сума продажу 0 грн → очікується: приймається (AC-75); чистий прибуток не від'ємний за правилом, виплата 0 грн з попередженням.
- Чистий прибуток рівно 100 грн → очікується: виплата 0 грн; рівно 100,01 грн → виплата 0,01 грн.
- Сума продажу з трьома знаками після коми або з нечисловим текстом → очікується: блок (AC-75).
- Вага друку 0 г → очікується: приймається, вартість друку 0 грн (AC-15).
- Коефіцієнт податку рівно 1 → очікується: приймається; рівно 0 → блок (AC-48).
- Борг Батька більший за нову виплату → очікується: залишок боргу переноситься, сума, що належить, 0 грн, жодних від'ємних виплат (AC-50).
- Дві партії з однаковою датою закупівлі → очікується: першою береться внесена раніше (AC-60).
- Рядок Excel із кольором, якого немає в таблиці відповідності → очікується: у списку очікування, не вгадується (AC-41).
- Небезпечний текст (теги, лапки) в імені клієнта, ТТН, примітках, назвах довідників → очікується: відображається як звичайний текст, не виконується (`spec.md` §6.1).
- Збій читання даних на екрані → очікується: повідомлення «Не вдалося завантажити дані» й кнопка «Спробувати ще» (`screens.md`, Global rules).
- Спроба створити друге замовлення після закінчення залишку між відкриттям форми й збереженням → очікується: блок при збереженні за AC-10 (одночасність вилучена AC-13, перевірка залишку при збереженні лишається).
- Стороння особа викликає дію напряму, без перегляду сторінки → очікується: відмова без зміни даних (кожна дія перевіряє сесію).
- Перенесене замовлення: спроба скасування в кожному стані доставки → очікується: блок (AC-52).
- Збій бази в середині списання за кількома партіями → очікується: нічого не збережено, залишки всіх партій без змін (одна транзакція).

## Test data

- **Seed strategy:** фабрики сутностей за `data-model.md`: акаунт, компонент, партія (кількість, ціна в копійках, дата закупівлі, магазин), пресет, джерело, замовлення зі складом і розподілом за партіями, виплата. Суми завжди цілі копійки. Типові набори названі за сценарієм: «дві партії кулерів 2×85 і 10×95», «борг Батька −681 грн», «перенесене відправлене замовлення з виплатою 500 грн».
- **Integration dependency:** окремий тимчасовий файл бази на кожен набір тестів, з прогоном усіх міграцій з `migrations/` (разом перевіряє, що вони відтворювані). Мок бази заборонений.
- **Cleanup boundary:** per-test для integration (транзакція з відкатом або чиста база на тест), per-suite для e2e-through-UI (один запуск застосунку, база скидається до чистого набору перед кожним сценарієм). Файли баз видаляються після прогону.
- **Час:** годинник передається параметром (вікно блокування входу, дата закупівлі); справжній час у тестах не використовується.
- **Файл Excel:** для перенесення береться навчальний зразок із незначним числом рядків, що містить усі відомі кольорові стани й один неоднозначний рядок; справжня таблиця власника не комітиться.

## NFR validation (load)

- **Затримка p95 створення замовлення ≤ 1 000 мс** → scenario: 2 одночасні користувачі, нове замовлення зі складу з 3 кулерів кожні 2 секунди, 120 секунд, на базі з 2 000 замовленнями й 500 партіями; assert p95 ≤ 1 000 мс і 0 помилок.
- **Затримка p95 відкриття панелі при 2 000 замовленнях і 500 партіях ≤ 2 000 мс** → scenario: 2 одночасні користувачі відкривають панель кожні 2 секунди, 120 секунд, на тих самих даних; assert p95 ≤ 2 000 мс і 0 помилок.
- **Точність грошей, 0 розбіжностей** → це не навантаження, а перевірка інваріантів: на наборі з випадковими партіями й замовленнями для кожної партії «закуплено = списано + залишок», усі суми цілі копійки, рівна половина копійки округлена вгору. Рівень unit (правила) + integration (збережені дані), у кожному прогоні CI.
- **Адаптивність 360 px і 1 280 px** → усі e2e-through-UI сценарії груп A–C прогоняються на двох ширинах; visual-regression знімки SCR-01…SCR-11 на двох ширинах (вибір Власника цього не вимагав, тож це пропозиція для `implement`, див. нижче).
- **Доступність ≥ 99 % на місяць** → не навантажувальний тест: вимірюється зовнішньою перевіркою адреси `/healthz` у роботі, не входить у CI-набори. <!-- N/A for load: availability is monitored in operation, not tested pre-release -->

## CI placement

- На кожен PR: unit, integration (швидкі, на тимчасовій базі), перевірка міграцій.
- Перед релізом або за розкладом: e2e-through-UI на двох ширинах (потрібна зібрана збірка застосунку), load на даних 2 000 замовлень і 500 партій, visual-regression, якщо стенд буде.
- Порядок збірки: e2e-through-UI запускається лише після успішної production-збірки застосунку.
