---
status: Living
tool: code
figma_file: ""
pen_file: ""
updated_at: "2026-12-24"
---

# Design system — cooling-systems

> Дизайн-канон проєкту, створений один раз `design-system` і той, що читають `ux-flows`,
> `screens`, `implement`, `review`. Закомічений: вибір інструмента й інвентар спільні для команди.
> `docs/architecture-map.md` §Frontend / UI foundation лишається інвентарем **коду**; цей файл —
> дизайн-канон (інструмент, платформа, токени, компоненти, наскрізні правила). Оновлюється через
> `/sdd:design-system`, коли змінюється основа.

## Platform posture

- **Posture:** responsive-both — двоє користувачів, обоє працюють і з телефона, і з комп'ютера.
- **Breakpoints / device classes:** дві розкладки: нижче `xl` (1 280 px; орієнтир 360 px) і `xl` та вище (≥ 1 280 px). Префікс `xl:` у Tailwind перемикає меню з нижньої панелі на бічне.

## Design tool

- **Tool:** code — у сесії немає Figma/Pencil MCP; екрани малюються markdown-каркасами в `screens.md`.
- **Library location:** компоненти в репозиторії і є бібліотекою (`src/app`, коли з'являться).

## Token source

- **Styling approach:** Tailwind CSS 4 + власні компоненти (рішення design 2026-12-24, [ADR-0007](features/cooling-systems/adr/0007-style-the-ui-with-tailwind-css-and-own-components.md)); токени в `@theme` у `src/app/globals.css:4`, PostCSS-плагін у `postcss.config.mjs:1`.
- **Colors:** `brand-50/600/700` (`#eff6ff`, `#2563eb`, `#1d4ed8`), `surface` `#ffffff`, `canvas` `#f4f5f7`, `ink` `#111827`, `muted` `#6b7280`, `line` `#d1d5db`; повідомлення: `danger-50/700` (`#fef2f2`, `#b91c1c`), `success-50/700` (`#f0fdf4`, `#15803d`), `warning-50/700` (`#fffbeb`, `#b45309`), `info-50/700` (`#eff6ff`, `#1d4ed8`).
- **Spacing / sizing:** стандартна шкала Tailwind; `nav-bottom` 4 rem (висота нижньої панелі) і `nav-side` 15 rem (ширина бічного меню); мінімальна висота інтерактивних елементів `min-h-11` (44 px).
- **Typography:** системний шрифт (`--font-sans`: `ui-sans-serif, system-ui, …`); текст полів `text-base`, підписи й кнопки `text-sm`, підказки `text-xs`.
- **Money display:** `formatKop` (`src/app/_lib/format.ts:7`) — «1 234,56 ₴» з нерозривними пробілами; лише відображення, значення лишаються цілими копійками.

## Component inventory

Усі компоненти — у `src/app/_components/ui/` (приватна папка App Router), серверні, без клієнтського стану. Текст користувача виводиться React-ом як текст (без `dangerouslySetInnerHTML`). Поля мають id `field-<name>`, помилка під полем має id `field-<name>-error`.

| Component | Source (`file:line` / node / URL) | States it supports | Notes |
|---|---|---|---|
| AppShell | `src/app/_components/ui/app-shell.tsx:57` | розділ поточний (`aria-current`); «Ще» відкрито/закрито; 360 px / 1 280 px | нижня панель (чотири розділи + «Ще» з Довідниками, Налаштуваннями, «Вийти») нижче `xl`, бічне меню з шістьма розділами й «Вийти» від `xl`; однаково для обох акаунтів (AC-04); «Ще» — нативний `<details>`; клієнтський компонент (`usePathname` для підсвічування поточного розділу, бо layout не перерендерюється при навігації), `signOut` — адреса або Server Action |
| Button | `src/app/_components/ui/button.tsx:16` | default, pending («Зберігаю…», `aria-busy`), disabled; варіанти primary / secondary / danger | `type="button"` за замовчуванням; висота ≥ 44 px |
| TextField | `src/app/_components/ui/text-field.tsx:11` | default, error (`aria-invalid`, `aria-describedby`), disabled | логін, пароль (`type="password"`), назва, ТТН, дата |
| NumberField | `src/app/_components/ui/number-field.tsx:15` | default, error, disabled | текстове поле з числовою клавіатурою (`inputMode`): цілі й десяті грама (`step="0.1"`); значення розбирає `domain` |
| MoneyField | `src/app/_components/ui/money-field.tsx:12` | default, error, disabled | ввід у гривнях рядком («1700,50»), суфікс ₴; у копійки переводить сервер |
| SelectField | `src/app/_components/ui/select-field.tsx:16` | default, placeholder, error, disabled | компонент, магазин, джерело, пресет |
| Checkbox | `src/app/_components/ui/checkbox.tsx:9` | unchecked, checked, disabled | «без податку»; уся строка клікабельна |
| FormField | `src/app/_components/ui/form-field.tsx:16` | без помилки, з помилкою під полем (`role="alert"`), з підказкою | обгортка «підпис + поле + текст помилки»; експортує `controlProps` і `CONTROL_CLASS` для полів |
| Alert | `src/app/_components/ui/alert.tsx:13` | error (`role="alert"`), info, success, warning (`role="status"`) | підсумок угорі форми, коли помилка не про одне поле |
| StatusBadge | `src/app/_components/ui/status-badge.tsx:36` | оплата (не оплачено / оплачено), доставка (не відправлено / відправлено / отримано), виплата (не віддано / віддано), скасовано, архів, вичерпана | завжди з текстом, колір не єдина ознака; `data-status` для тестів |
| Money | `src/app/_components/ui/money.tsx:4` | додатна, нуль, від'ємна (`data-negative`, червона) | `formatKop` над цілими копійками; не переноситься (`whitespace-nowrap`) |
| Card | `src/app/_components/ui/card.tsx:4` | з назвою / без | контейнер секції екрана |
| StatCard | `src/app/_components/ui/stat-card.tsx:4` | значення (будь-який вузол, зазвичай `Money`), підказка | плитка числа: закуплено, продано, баланс |
| DataList | `src/app/_components/ui/data-list.tsx:27` | таблиця від `xl` (1 280 px), картки нижче; рядки-посилання; порожній список → `EmptyState` | одні й ті самі дані в обох розкладках; довгі назви переносяться (`break-words`), сторінка не скролиться вбік; поле `primary` стає заголовком картки |
| Skeleton | `src/app/_components/ui/skeleton.tsx:2` | N рядків-заглушок | `role="status"` із прихованим текстом «Завантаження…»; для SCR-02, 03, 05, 08 |
| EmptyState | `src/app/_components/ui/empty-state.tsx:6` | напис, підказка, дія | порожній список із наступним кроком |
| Tabs | `src/app/_components/ui/tabs.tsx:6` | поточна вкладка (`aria-current`) | вкладки-посилання (поточна в адресі), для довідників |
| ConfirmPanel | `src/app/_components/ui/confirm-panel.tsx:23` | default, pending; primary / danger | підтвердження кроком на екрані, не модальний діалог; без «підтвердити» дія не виконується, «Не скасовувати» лише виходить |
| BatchPicker | `src/app/_components/ui/batch-picker.tsx:34` | пропозиція FIFO з розбиттям між партіями, ручний вибір (поле «взяти» на партію), бракує N із підказкою звідки добрати, немає на складі, помилка компонента | вичерпані партії не показуються; лише показує й повідомляє про зміни, ціну й перевірку рахує сервер; використовується в клієнтській формі SCR-06 |

## Interaction & writing conventions

- **Errors:** текст `AppError.message` українською під полем (`FormField`) і підсумок `Alert variant="error"` угорі форми, коли помилка не про одне поле; помилки йдуть через `AppError` (`src/shared/errors.ts:1`) з `code` і `message`.
- **Empty states:** не вирішено — фіксується першим екраном зі списком.
- **Loading:** у формах кнопка збереження стає pending з підписом «Зберігаю…» й вимкнена (`Button pending`); `Skeleton` для читальних екранів додає T25.
- **Validation:** на сервері; форма лишається відкритою, помилка біля поля; поля грошей і ваги приймають текст, а не число браузера.
- **Microcopy tone:** українська мова інтерфейсу, коротко й по справі; суми в гривнях, зберігаються в копійках.
