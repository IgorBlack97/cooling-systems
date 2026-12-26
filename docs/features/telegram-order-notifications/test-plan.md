---
status: Draft
owner: "Igor Black"
reviewers: ["Tech Lead"]
updated_at: "2026-12-26"
feature_size: "M"
---

# Test plan — telegram-order-notifications

CRM на сервері веде в групі Telegram по одній картці на замовлення й редагує її після змін; відставання та втрати видно у списку замовлень ([spec](./spec.md) §5, [SAD](./sad.md) §8, [tasks](./tasks.json)).

## Levels

| Level | Scope | Strategy |
|---|---|---|
| unit | Текст картки, черговість, правила ввімкнення, розбір відповідей Telegram, правила попереджень. | Чисті функції, без бази й мережі; поруч із кодом. |
| integration | Відправник і стан карток проти справжньої бази. | Одноразова тестова база; замість Telegram локальний підроблений сервер, адресу якого задає лише змінна середовища; підмінний годинник. |
| contract | Межа з Telegram Bot API. | Живі відповіді, записані в T1 (`_audit/telegram-live-check.md`), є еталоном: unit-тести розбору й підроблений сервер відтворюють саме їх. |
| e2e-through-UI | Попередження у списку замовлень і робота з замовленнями. | Зібраний застосунок, дії через справжній інтерфейс. |
| load | Числові NFR із spec §6. | Наявними засобами репозиторію, див. нижче. |

Рівень `e2e` окремо не потрібен: назовні фіча віддає лише запити в Telegram, і їх перевіряє integration. Component і visual-regression не застосовуються: у репозиторії таких тестів немає, а нова частина інтерфейсу — один блок попереджень.

## AC coverage

| AC (spec.md §5) | Test name (intent-based) | Level | Expected outcome |
|---|---|---|---|
| AC-01 | new order gets one card with sound | integration | Надіслано одну картку зі звуком: номер, назва, ТТН, стан. |
| AC-01b | late card of a new order keeps its sound and jumps the backfill queue | unit | Нове замовлення обирається раніше за тихі старі. |
| AC-01b | order created during an outage is sent with sound after recovery | integration | Після відновлення картка йде зі звуком. |
| AC-02 | card text carries only number, kit name, TTN and status | unit | Клієнта, телефону, коментаря, складу й сум у тексті немає; порожня назва не дає рядка. |
| AC-02 | requests to Telegram never contain customer or money data | integration | У жодному надісланому чи відредагованому тексті цих даних немає. |
| AC-03 | changing status, TTN or kit name edits the same card | integration | Редагується те саме повідомлення; нового не надіслано; скасування видно на картці. |
| AC-04 | reverted change produces no action | unit | Текст збігається з надісланим, тож запиту немає. |
| AC-04 | several changes end with the last saved state and no second card | integration | Одна картка з останнім станом. |
| AC-04 | edit with a lost reply is repeated even if the order was reverted | integration | Непідтверджена картка редагується знову й показує збережений стан. |
| AC-05 | deleted order keeps its card with a deleted mark | unit | Замість стану «Видалено»; номер, назва, ТТН ті самі. |
| AC-05 | deleting an order edits its existing card | integration | Те саме повідомлення отримує позначку. |
| AC-06 | order deleted before the first send gets no card | unit | Дії надсилання немає; рядок без номера повідомлення прибирається. |
| AC-06 | after recovery a deleted order is skipped and a cancelled one is sent as cancelled | integration | Для видаленого запитів немає; скасоване отримує картку «Скасоване». |
| AC-07 | first enable backfills silently from oldest to newest | integration | Усі невидалені замовлення, у будь-якому стані, отримують по одній тихій картці в порядку номерів. |
| AC-07 | restart during backfill continues where it stopped | integration | Уже надіслані не повторюються, решта доходять, межа не зсувається. |
| AC-08 | orders save normally while Telegram is unreachable | integration | Створення й зміна успішні, коли підроблений сервер не відповідає. |
| AC-08 | cards catch up after Telegram returns, without user action | integration | Картки створені чи оновлені самі, відставання скинуте. |
| AC-09 | refused card is postponed alone | unit | Картка з відкладенням пропускається, наступна обирається одразу. |
| AC-09 | refusal of one card does not delay the others | integration | Інші картки надіслані й оновлені; відкладена лише відмовлена. |
| AC-10 | lag warning appears only after 15 minutes and counts waiting cards | unit | До 15 хвилин немає; після — кількість і причина. |
| AC-10 | a general outage marks every waiting card as lagging | integration | Відставання записане всім, хто чекає, а не лише пробуваній картці. |
| AC-10 | orders list shows the lag warning and drops it after catch-up | e2e-through-UI | Попередження з кількістю й причиною; після наздоганяння та перезавантаження його немає. |
| AC-11 | missing or uneditable message is classified as a lost card | unit | Відповідь дає клас «втрачена», а не відмову всієї групи. |
| AC-11 | lost card gets no replacement and is retried only after the next order change | integration | Нового повідомлення немає; без зміни повторів немає; після зміни спроба є, невдача повертає прибране попередження. |
| AC-11 | owner dismisses a lost-card warning and it stays dismissed | e2e-through-UI | Номер замовлення видно; після прибирання й перезавантаження попередження немає. |
| AC-11b | group-wide refusal is not treated as a lost card | unit | Прибраний бот і перетворення на супергрупу дають клас «група недоступна». |
| AC-11b | unavailable group loses no cards and recovers by itself | integration | Жодна картка не втрачена, причина записана; після виправлення картки оновлюються самі. |
| AC-11b | orders list shows the group problem at once | e2e-through-UI | Причину видно без 15 хвилин очікування. |
| AC-12 | missing settings mean off, partial or rejected settings mean bad settings | unit | Обидва порожні — вимкнено; одне заповнене чи відхилене — неправильні. |
| AC-12 | bad settings are reported at startup and missed cards arrive silently after the fix | integration | Причина записана одразу, навіть коли нема що надсилати; після виправлення картки тихі. |
| AC-12 | orders work as usual and the settings warning follows the state | e2e-through-UI | Замовлення створюється; при неправильних налаштуваннях причину видно, при відсутніх блоку немає. |
| AC-12b | re-enabling moves the quiet boundary and keeps existing cards | unit | Межа — найновіше замовлення; картки не забуваються. |
| AC-12b | re-enable with the same group updates old cards and creates missing ones silently | integration | Другої картки немає; нові для групи — тихі. |
| AC-12c | switching the group resends all live orders silently and leaves the old group alone | integration | У новій групі тихі картки всіх невидалених; у стару запитів немає. |
| AC-13 | a copy without settings sends nothing even with cards copied from the server | integration | Нуль запитів; рядки карток не змінені. |
| AC-14 | the sender never reads anything from the group | integration | Серед запитів є лише надсилання, редагування й перевірка групи; повідомлень і реакцій CRM не отримує, замовлення й картки не змінюються. |

## Edge cases / error paths

Помилки й авторизація (AC-08, AC-09, AC-10, AC-11, AC-11b, AC-12, AC-13, AC-14) мають власні рядки вище. Додаткові межові випадки:

| Case | Level | Expected outcome |
|---|---|---|
| Відповідь «текст не змінився» | unit | Успіх. |
| Перевищено темп, сервер називає паузу | integration | Нового запиту до кінця паузи немає. |
| Тайм-аут, помилка сервера, відповідь не того формату | unit | Тимчасовий збій, повтор із паузою не більше 60 секунд. |
| Помилка запиту містить адресу з ключем бота | unit | Ключа в причині немає. |
| Повний прогін із відмовами й тестовим ключем | integration | Ключа немає в журналі та в жодній таблиці. |
| Замовлення повернулося до надісланого тексту під час відставання | unit | Відставання скидається, попередження зникає. |
| Тексти відрізняються лише регістром | unit | Картка редагується. |
| База тимчасово недоступна | integration | Крок пропущено, цикл живий. |
| Прибрати попередження не вдалося записати | integration | Дія повертає помилку, попередження лишається. |
| Замовлення створене під час першого заповнення | integration | Зі звуком, поза чергою. |

## Test data

- Seed strategy: наявна `makeOrder` плюс `makeCard` і `setSenderState` з [data-model](./data-model.md) §Test fixtures; лише вигадані дані, група `-100000`, ключ явно тестовий.
- Integration dependency: окрема тестова база (назва закінчується на `_test`) в одноразовому контейнері, як у наявних тестах; база не мокається. Telegram — зовнішній, тому його замінює локальний підроблений сервер.
- Cleanup boundary: per-test. `resetDatabase` треба доповнити: стирати `notification_cards` **до** `orders` (зовнішній ключ) і повертати `notification_sender` до початкового рядка. Підроблений сервер забуває запити між тестами, цикл відправника зупиняється після кожного тесту.
- Тести ніколи не беруть справжні налаштування з `.env`: ключ і група в тестовому оточенні задаються явно (порожні або вигадані), адреса Bot API — лише локальна.
- У e2e-through-UI застосунок запускається без налаштувань, тож на старті пише стан «вимкнено». Тест задає стан відправника після запуску, інакше старт його перезапише.

## NFR validation (load)

Час у сценаріях підмінний, крім затримки збереження. Інструменти ті самі, що вже в репозиторії. Цифри записуються в `_audit/`.

| NFR (spec §6) | Rate | Duration | Metric | Threshold |
|---|---|---|---|---|
| Затримка картки | 3 зміни на хвилину поверх 100 наявних карток | 10 хвилин | 95-й перцентиль від збереження до прийняття картки | ≤ 60 с |
| Затримка збереження | 20 збережень поспіль: без відправника та з відправником, коли Telegram не відповідає | один прогін кожного | різниця 95-х перцентилів | ≤ 200 мс |
| Темп у групу | безперервне заповнення 100 карток | близько 5 хвилин | найбільша кількість запитів за будь-які 60 с | ≤ 20 |
| Наздоганяння | 20 відсталих карток | від відновлення зв'язку | час до останньої прийнятої картки | ≤ 5 хвилин |
| Перезапуск | заповнення 30 замовлень із перезапуском посередині | до кінця заповнення | незавершені оновлення, що загубилися | 0 |

Не покривається автоматично, перевіряється вручну в T1 і після ввімкнення: чи справді тиха картка без звуку, чи редагується картка старша за 48 годин, реальна затримка з журналу сервера.

## CI placement

Як у наявному CI: усі рівні, зокрема load, на кожен PR і перед випуском із `main`. Сценарії з підмінним годинником швидкі, тому окремий розклад не потрібен.
