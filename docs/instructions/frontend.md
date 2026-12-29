# Frontend TeachLoom

Next.js (App Router, `output: "standalone"`), React 19, TypeScript, Ant Design,
Zod, Vitest и Playwright. Архитектурные правила и слои — в
[frontend skill](../../.agents/skills/frontend/SKILL.md).

## CSR-only

Продуктовый UI работает в режиме CSR: запросы к backend выполняются только из
браузера через `src/api/client.ts` (`apiFetch`) на `NEXT_PUBLIC_API_BASE_URL`.
Server-side `fetch` продуктовых данных и BFF Route Handlers запрещены.

## Авторизация преподавателя

При открытии приложения `AuthProvider` выполняет клиентский запрос
`GET /auth/status` до монтирования рабочей оболочки и продуктовых запросов:

- **Защита отключена** (`enabled: false`): `AuthGate` сразу открывает рабочий
  интерфейс без кнопки выхода; переход на `/login` перенаправляет на `/`.
- **Защита включена** (`enabled: true`): при `authenticated: false` выполняется
  однократная попытка silent refresh (`POST /auth/refresh`). При неудаче
  выполняется редирект на `/login` (страница входа без `MainScreenLayout`,
  только поле пароля). В активной сессии в правом конце верхнего меню
  (`MainScreenLayout`) отображается кнопка-иконка выхода с tooltip «Выйти»
  (`POST /auth/logout`).
- **Отказ проверки статуса** (сеть, `500`, невалидный JSON): приложение
  остаётся заблокированным (fail-closed) и показывает экран ошибки с кнопкой
  «Повторить».
- **Cookies и авто-refresh**: `apiFetch` отправляет запросы с
  `credentials: "include"`. При `401` на защищённом маршруте выполняется
  single-flight `POST /auth/refresh` и однократный повтор исходного запроса
  (для `/auth/{login,refresh,logout,status}` и `skipAuthRefresh: true`
  авто-refresh не запускается).
- **CORS и `AUTH_COOKIE_SECURE`**: поскольку браузер отправляет `HttpOnly`
  cookie, в `services/backend/.env` в `CORS_ORIGINS` должен быть явно указан
  origin frontend (wildcard `*` запрещён). При развёртывании по HTTP в локальной
  сети (не `localhost`/`127.0.0.1`) с `DEBUG=false` задайте
  `AUTH_COOKIE_SECURE=false`, иначе браузер не передаст cookie.

## Dev (локальный запуск)

Порт dev-сервера: **3401**.

```sh
cd services/frontend
cp .env.example .env.local   # при необходимости скорректируйте NEXT_PUBLIC_API_BASE_URL
npm install
npm run dev
```

Или из корня репозитория:

```sh
make fe-dev
```

Приложение откроется на `http://127.0.0.1:3401`.

## API base URL

`NEXT_PUBLIC_API_BASE_URL` вшивается в клиентский бандл Next.js во время
`next build`. По умолчанию в Docker-сборке и `.env.example` используется
`http://127.0.0.1:8400` (опубликованный порт backend на хосте, не DNS-имя
контейнера Docker, так как запросы идут из браузера).

Для production-образа в CI поддерживается значение `NEXT_PUBLIC_API_BASE_URL=auto`
(регистронезависимо): в браузере адрес вычисляется автоматически как
`${protocol}//api.${hostname}` (без повторного добавления `api.`). Вне браузера
(SSR), на `localhost`, IP-адресе или хосте без точки режим `auto` завершается
явной ошибкой. Это позволяет использовать один образ frontend для нескольких
инстансов на разных доменах.

## Compose (Docker)

Порт контейнера: **3400**.

```sh
make fe-build
make fe
```

Или напрямую:

```sh
docker compose -p teachloom-frontend -f .docker-compose/docker-compose.frontend.yml up -d --build
docker compose -p teachloom-frontend -f .docker-compose/docker-compose.frontend.yml port frontend-service 3400
```

Приложение доступно на `http://127.0.0.1:3400`.

## Проверки и unit-тесты

Из `services/frontend`:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## Playwright E2E

E2E-тесты запускаются против живых контейнеров frontend (`:3400`) и backend
(`:8400`).

Одноразовая установка браузера:

```sh
cd services/frontend
npx playwright install chromium
# системные библиотеки Chromium (если отсутствуют):
# sudo npx playwright install-deps chromium
# либо локальный каталог .playwright-syslibs (подхватывается scripts/test-e2e.sh)
```

Запуск тестов:

```sh
npm run test:e2e
```

По умолчанию `scripts/test-e2e.sh` задаёт `PLAYWRIGHT_TEACHER_PASSWORD=admin` —
пароль преподавателя локального окружения разработки. Значение не хранится в
`services/frontend/.env*`: эти файлы попадают в контекст сборки образа.

При необходимости переопределить адреса или пароль (явно заданная переменная
окружения имеет приоритет над значением по умолчанию):

```sh
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3401 PLAYWRIGHT_API_URL=http://127.0.0.1:8400 npm run test:e2e
# Если пароль живого backend отличается от admin:
PLAYWRIGHT_TEACHER_PASSWORD=<пароль> npm run test:e2e
```

Сценарий проверки режима включённой защиты в `e2e/smoke.spec.ts` изолирован
через `page.route` и выполняется без изменения `services/backend/.env`.

### Секреты при падении E2E

Playwright при падении выводит call log запросов (заголовки `cookie`/`set-cookie`),
вводимые значения `fill(...)` и снимки страницы со значениями полей. Поэтому:

- spec-файлы импортируют `test`/`expect` только из `e2e/support/fixtures`
  (из `@playwright/test` — только `import type`), реальный пароль вводится через
  `fillSecret(locator, value)`, а не обычным `fill`;
- при падении значения заголовков `cookie`/`set-cookie`/`authorization`, cookie
  `access_token`, `refresh_token`, `tl_teacher_session`, `tl_project_access`,
  `tl_session`, параметр `token=` и точный пароль (`PLAYWRIGHT_TEACHER_PASSWORD`
  и значения `fillSecret`) заменяются на `<redacted>` в выводе репортера и в
  `test-results/**/error-context.md`: фикстура `request` маскирует ошибки запросов,
  teardown фикстуры `page` маскирует `testInfo.errors` (включая снимок упавшего
  матчера `errorContext`) и очищает поля пароля до снимка `# Page snapshot`;
- trace, video и screenshot выключены в `playwright.config.ts` (их Playwright не
  маскирует); с паролем живого backend не включайте их (`--trace`, `--video`) и
  запускайте только с репортером из конфигурации (`list`), без `--reporter`:
  ошибки шагов в `html`/`json`/`blob` сериализуются до маскирования;
- маскирование проверяет unit-тест `e2e/support/redaction.test.ts` в составе
  `npm test`; новые секретные cookie и заголовки добавляются в
  `e2e/support/redaction.ts` вместе с тестом.

## Доступы к проектам (`006_projects_access`)

- Frontend не хранит `NEXT_PUBLIC_PRESENTATIONS_BASE_URL` и не склеивает URL презентаций: все адреса (`presentation_url`, URL одноразового входа из `POST /projects/{project_name}/teacher-entry`, `url` в записях доступа) приходят от backend и валидируются через Zod.
- Ссылка в колонке «Наименование» имеет `href={presentation_url}` (`target="_blank"`, `rel="noopener noreferrer"`). Обычный левый клик синхронно открывает вкладку (`window.open("about:blank", "_blank")`), вызывает `POST /projects/{project_name}/teacher-entry` и переводит вкладку на полученный `url` (при ошибке вкладка закрывается, при блокировке popup показывается предупреждение). Модифицированный клик (Ctrl/Cmd/средняя кнопка) открывает чистый `href`.
- Кнопка «Поделиться» открывает двухшаговое модальное окно `ShareProjectModal` (шаг 1: наименование, длительность в часах и 7 ярлыков от «2 часа» до «навсегда»; шаг 2: `readOnly` поле с готовым `url` и кнопка копирования с fallback через `textarea`).
- Кнопка «Доступы» открывает справа `ProjectAccessesDrawer` шириной `50%` с 4 колонками («Наименование», «Выдан», «Действителен до», «Действия»), копированием ссылки и отзывом доступа с подтверждением через `App.useApp().modal.confirm` (см. `009_access_analytics`). Drawer «Доступы» и Drawer карточки проекта взаимоисключающие.
- Поле `presentation_url` добавлено в `KNOWN_PROJECT_KEYS` в `ProjectDetailDrawer.tsx`, чтобы не дублироваться в секции «Дополнительные поля».

## Экран «Проекты» и общие форматтеры (`008_table_improve`)

- **Общие утилиты:**
  - `src/lib/date.ts` (`formatDateTime(value, now?)`) — форматирует ISO-даты от backend (UTC с `Z`) в локальном часовом поясе браузера: `Сегодня в HH:MM`, `Вчера в HH:MM`, `Завтра в HH:MM` либо `dd.mm.yyyy HH:MM` (без запятой). Используется в `ProjectDetailDrawer` (`created_at`, `updated_at`, `changes[].dt`) и `ProjectAccessesDrawer` (`created_at`, непустой `expires_at`).
  - `src/lib/text.ts` (`truncateText(text, max)`) — обрезает строку с итоговой длиной `<= max` (`...` при `max > 3`, `1..3` точек при `max <= 3`, `""` при `max <= 0`) и возвращает признак `truncated`.
- **Таблица проектов (`ProjectsTable`) и экран (`ProjectsScreen`):**
  - 4 колонки: «Язык» (`""`, `"EN"`, `"CN"`, с `Tooltip` русского названия и ненулевой областью наведения для `""`), «Наименование» (обрезка до `50` символов, `Tooltip` только при обрезке), «Описание» (обрезка до `90` символов, `Tooltip` только при обрезке, пустое значение — `—`), «Действия» («Доступы», «Поделиться»).
  - В шапках первых трёх колонок — одиночная сортировка (`SortIndicator`) и popover-фильтры (`EnumFilterPopover` для языка с немедленным применением, `TextFilterPopover` с debounce `300 мс` для наименования и описания). Вся фильтрация и сортировка выполняются на backend (`GET /projects`).
  - В правой части заголовка «Проекты» (`projects-toolbar-actions`) расположена кнопка «Сбросить» (`danger`, `outlined`, иконка фильтра, подсказка «Сбросить все фильтры»), неактивная при отсутствии активных фильтров и сортировки; нажатие сбрасывает состояние мгновенно с отменой таймера debounce.
  - При ошибке загрузки `Alert` с кнопкой «Повторить» выводится над смонтированной `ProjectsTable` во flex-колонке, сохраняя шапку с фильтрами и sticky header.

## Отзыв доступа и окно «Статистика» (`009_access_analytics`)

- **Отзыв вместо удаления:** действие строки в Drawer «Доступы» — красная иконка `StopOutlined` с подсказкой «Отозвать доступ»; диалог «Отозвать доступ?» с текстом «Ссылка «<наименование>» перестанет открываться в течение 5 минут. История посещений сохранится.» и кнопкой «Отозвать доступ». После подтверждения `useProjectAccesses().revokeAccess` вызывает `revokeProjectAccess` (`DELETE /project-accesses/{id}`, backend выставляет `expires_at = now`) и убирает строку из списка; отмена запрос не отправляет. Задержка до 5 минут — следствие кэша проверки доступа в nginx.
- **Кнопка «Статистика»** (`BarChartOutlined`) — в `extra` Drawer «Доступы», доступна и при пустом списке, и при ошибке. `ProjectsScreen` хранит флаг открытия и монтирует `AccessStatisticsModal` для проекта Drawer; окно закрывается вместе с Drawer и при смене проекта.
- **Окно `AccessStatisticsModal`** (`Modal` шириной `960`, `destroyOnHidden`, заголовок «Статистика: <проект>»): `DatePicker.RangePicker` по датам (по умолчанию последние 7 календарных дней, включая текущий, в локальном поясе браузера), `Spin` при загрузке, `Alert` с «Повторить» при ошибке, `Empty` «За выбранный период посещений нет», иначе диаграмма Ганта.
- **Диаграмма `AccessSessionsChart`** на `recharts` (`BarChart layout="vertical"`): строка на ссылку («Без названия (<дата создания>)» для ссылки без наименования), полоса на сессию с минимальной шириной 1 % периода (сессия из одного пинга иначе невидима), ось времени и подсказка через `formatDateTime`. Подсказка показывает наименование, начало и конец, длительность («меньше минуты» для сессий короче 60 с, иначе «N ч M мин»/«M мин»), IP (`first → last` при различии) и User-Agent. Для тестов в jsdom компонент принимает фиксированную ширину `width` (у `ResponsiveContainer` там нулевой размер).
- **Данные:** `src/features/projects/services/accessSessions.ts` (`listAccessSessions` с `from`/`to` через `toISOString()`, Zod-валидация, чистые функции `defaultStatisticsPeriod`, `periodFromDates`, `formatSessionDuration`, `accessRowLabel`, `toGanttBars`), типы — `src/types/api/accessSession.ts`, хук `useAccessSessions` (перезагрузка при смене проекта/периода, `AbortController`, игнор устаревших ответов, `reload`).
- **Зависимости:** `recharts@^3.11.3` и явно закреплённый `react-is@19.3.1` (peer-зависимость `recharts` под версию `react`); проверка — `npm ls recharts react-is`.
- **Тест heartbeat:** `src/test/heartbeat.test.ts` исполняет `.docker-compose/nginx/heartbeat.js` (скрипт nginx, не модуль frontend) в jsdom с фейковыми таймерами и замоканным `fetch`: пинг сразу и каждые 60 с, пауза в скрытой вкладке, отказ во фрейме, однократный запуск и остановка после `401`.

## Папки проектов (`010_folders`)

- **Текущая папка в адресе:** `?folder=<uuid>` (`useCurrentFolder` на `useSearchParams`/`useRouter`/`usePathname` из `next/navigation`); без параметра — корень. Переходы в папку, по хлебным крошкам и кнопки браузера «Назад»/«Вперёд» меняют уровень без перезагрузки; фильтры, сортировка и режим фильтрации сохраняются. `src/features/projects/app/page.tsx` оборачивает `ProjectsScreen` в `Suspense` — без него `useSearchParams` ломает `next build`.
- **Хлебные крошки** (`FolderBreadcrumbs`, antd `Breadcrumb` + `next/link`) заменяют заголовок «Проекты»: «Проекты / <предки из `path`> / <текущая папка>», все элементы кроме последнего — ссылки, имена длиннее `32` символов обрезаются с подсказкой. Для неизвестной папки (`GET /folders/{id}` → `404`, а также не-UUID в адресе без запроса) вместо таблицы показывается «Папка не найдена» со ссылкой на корень; списки уровня запрашиваются только после загрузки карточки папки.
- **Корень — источник всех проектов:** в корне видны все проекты каталога; проект из корня можно только скопировать в папку, «удалить из корня» и «переместить из корня» нельзя.
- **Таблица:** одна antd `Table`, строки — размеченное объединение `ProjectsTableRow` (`src/types/ui/projectsTable.ts`, ключи `folder:<id>` / `project:<name>`). Папки текущего уровня идут над проектами при любой сортировке, фон строки папки — токен `colorWarningBg` (CSS-переменные на `.projects-table`, стили — `ui/projects-table.css`), вместо языка — `FolderOutlined` с подсказкой «Папка», в «Действиях» — «Переименовать» и «Удалить». Клик по строке папки открывает её (Drawer проекта не открывается). Внутри папки у проектов есть «Удалить» (`danger`, подсказка «Удалить из этой папки»); в корне и в глобальной выборке кнопки нет.
- **Режимы фильтрации:** составная кнопка `Space.Compact` — переключатель глобальной фильтрации (`GlobalOutlined`, `aria-pressed`, контурный/закрашенный, подсказка о режиме) и прежняя «Сбросить»; слева — кнопка «Папка» (`FolderAddOutlined`). Глобальная выборка (`useProjectsFilters().isGlobalSelection`) действует только при включённом режиме **и** активном фильтре: тогда уходит только `GET /projects` без `folder_id`, строк папок, перетаскивания и «Удалить» нет. Иначе (включая одну сортировку) выборка локальная (`useProjectsSelection`): `GET /folders?parent_id=` и `GET /projects?folder_id=` текущей папки, в корне — без обоих параметров. В `GET /folders` уходят только `name`, `description` и сортировка по наименованию/описанию; фильтр и сортировка по языку к папкам не применяются. «Сбросить» режим не меняет.
- **Действия и окна:** `FolderFormModal` (создание в текущей папке и переименование; клиентская проверка `validateFolderForm`: наименование `1..100`, описание `0..500` символов после обрезки; при `400` окно остаётся открытым с данными и `detail`), подтверждения удаления папки (называет уровень, куда поднимутся вложенные папки и проекты; файлы не меняются) и удаления проекта из папки (`App.useApp().modal.confirm`), `ProjectDropModal` («Отмена / Скопировать / Переместить»; в корне «Переместить» неактивна с пояснением «Из корня проект можно только скопировать — в корне видны все проекты»). Все изменения дерева — `POST /folders/actions` через `useFolderActions`; после успеха перезагружаются оба списка уровня и показывается `message.success`, при ошибке `detail` показывает общий клиент, строки остаются прежними.
- **Drag-and-drop:** нативный HTML5 (`useProjectsDragAndDrop`, без новых зависимостей): строки локальной выборки `draggable`, при перетаскивании остальные проекты получают `projects-row--unavailable`, цель под курсором — `projects-row--drop-target` / `projects-crumb--drop-target` (`colorPrimaryBg` + рамка `colorPrimary`). Цели проекта — другие папки и крошки папок-предков (крошка «Проекты» — нет); цели папки — другие папки и любые крошки, кроме текущего уровня. Отпускание папки сразу отправляет `move`, проекта — открывает окно выбора действия. Отпускание вне цели, `dragend` и Escape сбрасывают состояние; во время запроса перетаскивание отключено. С клавиатуры DnD недоступен (Non-Goal).
- **Данные:** `src/types/api/folders.ts`, `src/features/projects/services/folders.ts` (Zod-схемы с `satisfies z.ZodType<Dto>`, `fetchFolders`, `fetchFolder`, `createFolder`, `updateFolder` через `POST /folders/{id}`, `applyFolderActions`), `folderId` в `ProjectsQueryDto` → `folder_id`. Хуки: `useFolderPath`, `useFoldersList`, `useFolderActions`, `useProjectsSelection`, `useProjectsDragAndDrop`, `useCurrentFolder`; `useProjectsList` принимает `{ enabled }`.
- **Тесты:** экраны с `?folder=` подменяют `next/navigation` и `next/link` помощником `src/test/navigation.tsx` (`setTestUrl`, `getTestUrl`, `navigationModule`, `TestLink`) и рендерятся с `ConfigProvider theme={{ token: { motion: false } }}`, чтобы модальные окна закрывались синхронно; перетаскивание проверяется через `fireEvent.dragStart/dragEnter/dragOver/dragLeave/drop/dragEnd`.

## Верхнее меню и брендинг (`011_ui`)

- **Верхнее меню:** `MainScreenLayout` — `Layout` Ant Design из `Layout.Header`
  (`main-screen-top`, светлый фон, высота 56 px) и `Layout.Content` рабочей зоны.
  Порядок в шапке слева направо: заголовок `<h1>` с полным логотипом (`next/image`
  `/brand/logo_full.svg`, `alt="TeachLoom"`, высота 32 px, ссылка на `/`), сразу
  за ним `nav` «Главное меню» с `Menu mode="horizontal"` (`disabledOverflow`) и
  пунктами «Проекты», «Расписание», «Ученики» и «Настройки», затем слот действий `main-screen-actions-slot`, прижатый к
  правому краю (`margin-left: auto`). Бокового меню и режима сворачивания нет;
  новые разделы добавляются пунктами `NAV_ITEMS` верхнего меню.
- **Ассеты:** эталоны лежат в `docs/branding/` — `logo_full.svg` (полный логотип,
  исходник) и `logo_mark.svg` (краткий знак без надписи, квадратный `viewBox`).
  Build context образа — `services/frontend`, поэтому во frontend хранятся
  побайтные копии: `public/brand/logo_full.svg` (URL `/brand/logo_full.svg`) и
  `src/app/icon.svg` (копия `logo_mark.svg`). При изменении эталона обновите
  копию и сверьте `sha256sum` пары.
- **Фавикон:** только файловая конвенция Next.js `src/app/icon.svg` — Next.js сам
  добавляет `<link rel="icon" href="/icon.svg?…" type="image/svg+xml">` на всех
  страницах (включая `/login`) и отдаёт файл. `favicon.ico` и `metadata.icons` не
  используются; nginx, compose и Dockerfile для фавикона не меняются.
- **Тесты:** `src/app/MainScreenLayout.test.tsx` (логотип в заголовке, порядок
  шапки, горизонтальное меню, отсутствие бокового меню), `src/app/brandAssets.test.ts`
  (SVG-ассеты, квадратный знак без надписи, отсутствие `favicon.ico`),
  `e2e/smoke.spec.ts` (загрузка логотипа, `link[rel="icon"]` → `/icon.svg` с
  `image/svg+xml`, «Выйти» у правого края шапки).

## Ученики (`012_listeners`)

- **Маршрут и меню:** `src/app/students/page.tsx` монтирует
  `@/features/students/app/page` (`StudentsScreen`). В `NAV_ITEMS` верхнего меню
  третий пункт — «Ученики» (`TeamOutlined`, `/students`). Активный пункт
  выбирается по маршруту: `/students` и вложенные пути — «Ученики», `/schedule` и
  вложенные пути — «Расписание», `/settings` и вложенные пути — «Настройки», остальные — «Проекты».
- **Экран:** `TableViewLayout`; слева поиск «Поиск по ФИО» (`allowClear`, до 200
  символов, локальное состояние, в URL не попадает), справа «Сбросить» (как у
  проектов, неактивна при пустом поиске) и «Добавить» (`PlusOutlined`,
  `aria-label="Добавить"`) с `Dropdown` «Ученик» / «Группа». Дерево —
  `GET /students/tree` с debounce 300 мс; порядок строк берётся из ответа без
  пересортировки. Таблица — одна колонка без шапки (`showHeader={false}`), без
  сортировок, фильтров и колонки действий; строка группы (включая «Без группы») —
  наименование полужирным и число учеников секции в скобках: «Английский A1 (3)»;
  строки учеников — ФИО «Фамилия Имя О.» (без фамилии — «Имя О.») обычным
  начертанием с отступом 24 px. Ключ строки ученика —
  `<group_id | ungrouped>:<student_id>`, ученик из нескольких групп выводится в
  каждой. Группа и ученик открываются нажатием на всю строку (`onRow`):
  `students-row--clickable`, указатель, подсветка, `role="button"`, `tabIndex=0`,
  Enter и пробел; кнопок и ссылок в строках нет. Строка «Без группы»
  (`group_id = null`) не кликабельна. Пустой ответ при поиске — «Ученики не найдены»;
  ошибка загрузки — `Alert` с «Повторить».
- **Модалки:** `StudentFormModal` (поля «Фамилия», «Имя»*, «Отчество»,
  «Комментарий», «Группы» — `Select mode="multiple"` из `GET /student-groups`,
  пустой выбор — «Без группы») и `StudentGroupFormModal` (ширина 880 px,
  «Наименование»*, «Комментарий», «Состав»). Один компонент на создание и
  изменение; «Удалить» — только в режиме изменения, с подтверждением
  `modal.confirm` («Он будет исключён из всех групп» / «Ученики останутся в
  базе»). Длины проверяются Zod до отправки, `400` показывается `detail` в модалке.
  Если запись уже удалена (`404`), модалка показывает сообщение, а при закрытии
  дерево перезапрашивается. После сохранения или удаления модалка закрывается,
  дерево перезапрашивается с текущим поиском.
- **Редактор состава** (`GroupMembersEditor`, хук `useGroupMembers`): общая строка
  поиска и две панели «В группе (N)» / «Не в группе (M)», N и M — полные числа без
  учёта поиска, ученики — в порядке `GET /students`. Перенос — нативный HTML5 DnD
  (цель — противоположная панель, подсветка `student-members__panel--drop-target`)
  и кнопки-стрелки («Исключить из группы» / «Добавить в группу» в `aria-label`).
  Изменения локальны до «Сохранить», который отправляет один
  `POST /student-groups[/{id}]` с итоговым `student_ids`.
- **Поиск:** `matchesStudentSearch` повторяет правило backend: без учёта регистра,
  «ё» = «е», каждое слово запроса — подстрока фамилии, имени или отчества. Примеры
  в `services/students.test.ts` совпадают с backend-тестами.
- **Данные:** типы `src/types/api/students.ts`, `src/types/api/studentGroups.ts`,
  `src/types/ui/studentsTable.ts`; сервисы `features/students/services/students.ts`
  и `studentGroups.ts` (Zod-схемы с `satisfies z.ZodType<Dto>`,
  `buildStudentsTreeRows`, `splitGroupMembers`); формат ФИО `formatStudentName` —
  общая функция `src/lib/studentName.ts` (её использует и «Расписание»); хуки `useStudentsTree`,
  `useStudentEditor`, `useStudentGroupEditor`, `useGroupMembers`.
- **Тесты:** `services/*.test.ts`, `hooks/studentsHooks.test.ts`,
  `ui/StudentsScreen.test.tsx` (рендер с `ConfigProvider theme={{ token: { motion:
  false } }}`, перетаскивание — `fireEvent.dragStart/dragOver/drop`),
  `src/app/MainScreenLayout.test.tsx` (порядок пунктов и выделение по маршруту).

## Расписание (`013_calendar`)

- **Маршрут и меню:** `src/app/schedule/page.tsx` монтирует
  `@/features/schedule/app/page` (`ScheduleScreen`). Пункт «Расписание»
  (`CalendarOutlined`, `/schedule`) стоит в `NAV_ITEMS` между «Проекты» и
  «Ученики»; на `/schedule` и вложенных путях выделен только он.
- **Адрес:** `?workspace=<uuid>&week=YYYY-MM-DD` (`useScheduleUrlState`). Без
  `workspace` (и при неизвестном или удалённом UUID) выбран основной воркспейс
  (`is_main` из ответа backend); при выборе основного параметр убирается из
  адреса. `week` — понедельник недели: другой день приводится к понедельнику,
  некорректное значение — текущая неделя.
- **Экран:** `TableViewLayout`; слева `WorkspaceSelect` (порядок ответа backend,
  `optionRender` с кнопками «Изменить»/«Удалить» только у неосновных воркспейсов;
  кнопки гасят `mousedown`/`click` и не выбирают пункт). Последний вариант
  «Добавить воркспейс» открывает форму без изменения выбора и URL. Справа
  `WeekSwitcher` («Предыдущая неделя», `DatePicker
  picker="week"` с форматом «21.12–27.12.2026», «Следующая неделя»).
  `WorkspaceFormModal` — одно окно создания и переименования (поле
  «Наименование», до 100 символов, `400` — текст `detail` в окне); после создания
  выбирается новый воркспейс. Удаление — `modal.confirm`; удалённый выбранный
  заменяется основным. Если не загрузились воркспейсы, занятия недели или списки
  учеников и групп (без них подписи занятий были бы неверны), вместо календаря
  показывается `Alert` с «Повторить».
- **Календарь:** `WeekCalendar` — единственный модуль, импортирующий FullCalendar.
  Библиотека — `@fullcalendar/react@7.2.0` (точная версия) с peer
  `temporal-polyfill@^1.0.9`; плагины и стили только из подпутей
  `@fullcalendar/react/*` (`timegrid`, `interaction`, `locales/ru`,
  `themes/classic` + `skeleton.css`, `theme.css`, `palette.css`). Пакеты v6
  (`@fullcalendar/core`, `@fullcalendar/timegrid`, `@fullcalendar/interaction`,
  `@fullcalendar/daygrid`) **не ставить**: v7 запрещает смешивание. `dayjs` —
  явная зависимость (`DatePicker`/`TimePicker`). Опции — `buildWeekCalendarOptions`:
  `timeGridWeek`, `firstDay=1`, все 7 дней (скрытия дней нет), `allDaySlot=false`,
  `slotDuration` 30 мин, `snapDuration` 5 мин, `height="100%"`, `expandRows`,
  `editable`, `eventResizableFromStart`, `eventAllow` — в пределах одного
  локального дня; смена недели — `getApi().gotoDate(monday)`. Цвета темы classic
  подогнаны под antd CSS-переменными на `.schedule-calendar`.
- **Ось времени:** `computeTimeAxisBounds` (`services/scheduleWeek.ts`) — всегда
  включает 09:00–18:00 и расширяется по занятиям показанной недели: начало
  округляется вниз до часа, окончание — вверх; время суток — в поясе браузера,
  занятие через полночь учитывается частями по дням и только внутри недели;
  окончание в полночь — `slotMaxTime = "24:00:00"`.
- **Заголовок дня:** «Пн 21.12» и в той же строке справа `IconButton` «+» («Добавить занятие»)
  → `CalendarEventDrawer` с датой колонки. Без `navLinks` FullCalendar 7 ставит
  `aria-hidden` на содержимое заголовка; `dayHeaderDidMount` снимает его, чтобы
  кнопка была доступна.
- **Занятия:** подпись «10:00–11:00» и «Фамилия Имя О.» / наименование группы;
  ученик или группа вне активных списков — «Ученик удалён» / «Группа удалена».
  В форме один обязательный `Select` с поиском по активным группам («Г: Наименование
  группы») и ученикам («У: Фамилия Имя О»). Ключ включает тип и UUID. Поля времени —
  `TimePicker` (`HH:mm`, шаг 5 мин), дата только для чтения. Каждый выбор начала
  подставляет окончание через час. При сохранении используется значение поля,
  включая ручную правку. Окончание должно быть позже начала в тот же день:
  для 23:30 замените 00:30, например, на 23:55. Время уходит в ISO со смещением
  пояса браузера. Перенос и изменение границ — `POST /calendar-events/{id}/time`,
  при ошибке `revert()`, уведомление с `detail` и перезапрос недели. ПКМ
  (`eventDidMount` → `contextmenu`) открывает меню статусов. Под разделителем
  доступен пункт «Удалить занятие» → подтверждение
  «Удалить занятие?» → `DELETE`. Закрытие меню и отмена не отправляют запрос.
- **Высота:** документ не прокручивается; тело `TableViewLayout` и `.schedule-calendar`
  — `flex: 1; min-height: 0`, сетку времени FullCalendar прокручивает внутри себя,
  минимальная ширина колонки дня 112 px — при нехватке ширины горизонтально
  прокручивается только `.schedule-calendar`.
- **Данные:** типы `src/types/api/calendarWorkspaces.ts`,
  `src/types/api/calendarEvents.ts`, `src/types/ui/schedule.ts`; сервисы
  `features/schedule/services/calendarWorkspaces.ts`, `calendarEvents.ts`,
  `scheduleWeek.ts`, `participants.ts` (Zod `satisfies z.ZodType<Dto>`, вызовы через
  `apiFetch`); хуки `useScheduleUrlState`, `useCalendarWorkspaces`,
  `useWorkspaceEditor`, `useWeekEvents`, `useScheduleParticipants`,
  `useEventEditor`, `useEventInteractions`.
- **Тесты:** `services/*.test.ts` (Zod-отказы, пути и тела запросов через MSW,
  неделя и `?week=`, интервал недели при переходе на летнее время, все примеры
  оси из design D10), `hooks/scheduleHooks.test.tsx`, `ui/WeekCalendar.test.tsx`
  (сборка опций и рендер заголовков настоящим FullCalendar в jsdom),
  `ui/ScheduleScreen.test.tsx` (с заглушкой `WeekCalendar`: jsdom не даёт раскладки
  для DnD). В тестовой среде `@rc-component/util` выдаёт всем элементам
  `id="test-id"`, поэтому имя окна по `aria-labelledby` ненадёжно — окна ищутся по
  заголовку `.ant-modal-title` или `.ant-drawer-title`. Настоящие перетаскивание, resize, ПКМ, ось и
  отсутствие прокрутки документа — `e2e/schedule.spec.ts` против живых
  контейнеров (тестовые ученик и воркспейс создаются через API и удаляются).

## Шаблоны расписания (`014_calendar_templates`)

- **Маршрут и навигация** — `src/app/schedule/templates/page.tsx` монтирует
  `@/features/schedule/app/templates/page` (`Suspense` + `ScheduleTemplatesScreen`).
  Экран входит в фичу `schedule`, вложенный каталог `app` повторяет путь маршрута,
  поэтому календарь и форма занятия переиспользуются напрямую. В «Главном меню»
  остаётся активным пункт «Расписание» без нового пункта. На `/schedule` справа от
  селектора воркспейса расположена кнопка-ссылка `RouteIconButton` «Шаблоны» на
  `/schedule/templates?workspace=&week=` с клиентским переходом `router.push`, причём
  параметр `workspace` передаётся только для неосновного воркспейса.
- **Состояние адреса** — `?workspace=<uuid>&week=YYYY-MM-DD&template=<uuid>&templateWeek=<n>`
  в хуке `useScheduleTemplatesUrlState`. Исходные `workspace` и `week` экран не
  перезаписывает и использует для ссылки возврата и начальных значений окна
  применения. Параметр `template` задаёт выбранный шаблон с подстановкой первого в
  списке для пустого или неизвестного UUID, а `templateWeek` хранит позицию `1..N` со
  сбросом на первую неделю при смене шаблона или выходе за границы. Кнопка «Вернуться
  в расписание» ведёт на `/schedule` только с теми исходными `workspace` и `week`,
  которые были в адресе, сохраняя контекст при прямом входе и после перезагрузки.
- **Управление шаблонами** — `TemplateSelect` (`aria-label` «Шаблон», порядок ответа
  backend) содержит кнопки «Изменить» и «Удалить» у каждого шаблона и пункт «Добавить
  шаблон». Окно `TemplateFormModal` в режиме создания принимает «Наименование» (до
  100 символов) и «Число недель» (`1..52`, по умолчанию 1), а при изменении — только
  «Наименование». Удаление запрашивает подтверждение с пояснением, что созданные
  занятия расписания сохранятся. При пустом списке выводится «Шаблонов пока нет» с
  кнопкой «Создать шаблон».
- **Недели цикла** — `TemplateWeekControls` показывает кнопки «Предыдущая неделя
  цикла» и «Следующая неделя цикла», подпись «Неделя i из N» без календарных дат и
  полей CRM, а также действия «Добавить неделю» (в конец), «Дублировать неделю»
  (сразу после текущей), «Поменять местами» (меню «С неделей k»), «Очистить неделю»,
  «Удалить неделю» и «Применить шаблон». Очистка и удаление требуют подтверждения,
  удаление и обмен отключены при единственной неделе. После операции открывается
  добавленная неделя, копия, новая позиция перемещённой недели либо `min(i, N - 1)`
  после удаления, а ответ `404` перезапрашивает список недель.
- **Календарь шаблона** — переиспользует `WeekCalendar` с опорным понедельником
  `TEMPLATE_REFERENCE_MONDAY` (01.01.2001 внутри сервиса) и
  `formatDayTitle=formatWeekdayShort` («Пн» … «Вс»). При кастомной подписи дня скрытая
  полная дата FullCalendar получает `aria-hidden`, чтобы экранный диктор не читал
  опорную дату, тогда как на `/schedule` прежнее поведение сохранено. Форма
  `CalendarEventFormModal` принимает `dayLabel` «День недели», форматтер
  `formatTemplateWeekday` и `save(values, date)`. Общие поля вынесены в
  `CalendarEventFields`, тело запроса шаблона строит `buildTemplateEventCreatePayload`.
  Запросы шаблона передают `{weekday, start_minute, end_minute}` с `end_minute = 1440`
  для полуночи, перенос и изменение границ идут в
  `POST /calendar-template-events/{id}/time` с откатом `revert()` при ошибке, а меню
  ПКМ «Удалить занятие» вынесено в общий `EventContextMenuDropdown`.
- **Применение цикла** — `TemplateApplyModal` открывает поля «Воркспейс» (исходный
  либо основной), «Первая неделя» (`WeekSwitcher` с исходной неделей), «Число недель»
  (`1..52`, по умолчанию `N`), «Часовой пояс» браузера только для чтения и памятку о
  правилах пропуска занятых недель, старте с первой недели цикла и повторном
  заполнении полностью очищенных недель. Запрос отправляется только по кнопке
  «Применить». При успехе окно закрывается с разовым уведомлением «Создано занятий: X.
  Пропущено занятых недель: Y.», при ошибке `400` или `404` остаётся открытым и
  показывает `detail` вместе с пометкой «Занятия не созданы».
- **Модули и тесты** — типы лежат в `src/types/api/calendarTemplate*.ts` и
  `src/types/ui/scheduleTemplates.ts`, сервисы — в
  `features/schedule/services/calendarTemplate*.ts`, хуки — `useScheduleTemplatesUrlState`,
  `useCalendarTemplates`,
  `useTemplateEditor`, `useTemplateWeeks`, `useTemplateWeekActions`,
  `useTemplateWeekEvents`, `useTemplateEventEditor`, `useTemplateEventInteractions`,
  `useTemplateApply`. Набор Vitest включает `services/calendarTemplate*.test.ts`,
  `hooks/scheduleTemplatesHooks.test.tsx`, `ui/ScheduleTemplatesScreen.test.tsx`,
  проверку `formatDayTitle` в `ui/WeekCalendar.test.tsx` и ссылки «Шаблоны» в
  `ui/ScheduleScreen.test.tsx`. Сквозной сценарий `e2e/scheduleTemplates.spec.ts`
  проверяет на живых контейнерах создание двухнедельного шаблона с переносом и
  растягиванием, перезагрузку (главное меню без нового пункта, выделено
  «Расписание»), применение с пропуском занятой недели, повтор без
  дублей, ошибку удалённого участника, возврат в расписание, прямой вход и очистку
  тестовых данных в `afterEach`.


## Статусы занятий в календаре (`015_calendar_statuses`)

- В верхнем меню «Настройки» (`SettingOutlined`) открывает `/settings`.
  Экран `SettingsScreen` показывает общий для всех воркспейсов справочник.
  Если в ответе API `name` равен `null`, заголовок остаётся «Статусы занятий в календаре».
  Кнопка «+» возле заголовка открывает `StatusModal` для создания.
  Нажатие на строку открывает то же окно для изменения названия и цвета.
  Цвет выбирается в `ColorButtons`: группа (`role="group"`, «Цвет») из четырёх
  обычных кнопок равной ширины в порядке `palette`. Неактивная — контур и подпись
  цветом образца на прозрачном фоне, активная залита цветом, подпись `contrast_color`,
  состояние в `aria-pressed`, выбор мышью, Enter или Space. При создании активна
  первая кнопка палитры, при правке — цвет статуса.
  Удаление доступно только в режиме редактирования. После подтверждения статус
  снимается со всех занятий. Если сохранить не удалось, окно остаётся открытым.
- Порядок строк `StatusList` — порядок `statuses` из API, он же в меню ПКМ; новые
  статусы попадают в конец. Слева в строке ручка `HolderOutlined` («Переместить
  статус «…»»): нативный HTML5 drag-and-drop за ручку с линией места вставки
  (`useStatusDragAndDrop`, без новых зависимостей) и стрелки вверх/вниз на ручке.
  Каждое перемещение отправляет полный список `ids` в
  `POST /user-settings/{setting_id}/calendar-statuses/order`; отпускание на прежнем
  месте и стрелки на краях списка запроса не отправляют. На время запроса ручки
  заблокированы, после ответа фокус возвращается на ручку перемещённого статуса.
  При ошибке показывается `detail` и справочник перечитывается.
- `src/features/settings/services/calendarStatuses.ts` получает справочник
  через `GET /user-settings/calendar-statuses` для обоих экранов и проверяет его через Zod.
  Источник четырёх образцов цвета — поле `palette`. Серый `no_status_color`
  предназначен только для занятий без статуса. Запись через
  `POST /user-settings/{setting_id}/calendar-statuses`, удаление через
  `POST /user-settings/{setting_id}/calendar-statuses/remove`. UI-адрес остаётся `/settings`.
- `useWeekEvents` читает настройки вместе с занятиями при загрузке недели.
  Если ссылка `status_id` отсутствует в справочнике, обе части повторно
  запрашиваются один раз. При повторном расхождении или ошибке доступна
  кнопка «Повторить». Время и имя участника отображаются контрастным цветом.
  У занятия со статусом в правом верхнем углу карточки плашка
  `.schedule-event__status` с названием: фон `contrast_color`, текст цветом статуса,
  10px, ширина до 60% с многоточием и полным текстом в `title`. Плашка сжимается
  раньше времени, поэтому время видно и в 30-минутном занятии. Без статуса плашки нет.
- В меню по ПКМ выберите «Без статуса» или один из статусов. Текущий пункт
  отмечен галочкой и недоступен. Выбор отправляет
  `POST /calendar-events/{event_id}/status` с `status_id` (UUID или `null`).
  Цвет обновляется после успеха. При ошибке происходит повторное чтение недели
  и настроек. Редактор шаблонов не запрашивает справочник, в меню остаётся
  только удаление. После применения шаблона занятия серые.
- Проверки в Chromium через `npm run test:e2e -- e2e/schedule.spec.ts e2e/scheduleTemplates.spec.ts`
  охватывают настройки, кнопки цвета, перетаскивание и стрелки с сохранением после
  перезагрузки, порядок меню, плашку и фактические цвета, перенос и удаление
  статуса в двух отдельных воркспейсах, а также применение шаблона. Сценарий
  работает с непустым справочником: удаляет только свои статусы и восстанавливает
  исходный порядок остальных.


## Подробности занятия (`016_calendar_event_drawer`)

- На `/schedule` кнопка «+» открывает правый `CalendarEventDrawer` для создания.
  Клик по занятию открывает панель с датой и временем в поясе браузера и
  участником только для чтения. Время меняется переносом и растягиванием в сетке.
- Панель предлагает «Без статуса», затем статусы в порядке настроек. Поле
  «Комментарий» сохраняет переносы и считает кодовые точки Unicode. Допускается
  до 2047 включительно. Пустое поле очищает сохранённый текст. При ошибке
  панель показывает `detail` и оставляет ввод. «Отмена» закрывает черновик.
- Создание отправляет статус и комментарий вместе с участником и временем.
  При правке оба поля отправляются в `POST /calendar-events/{event_id}/details`.
  При успехе панель закрывается и неделя перечитывается.
- Карточка показывает текст комментария одной строкой с многоточием при
  переполнении. При наведении подсказка сохраняет переносы и переносит длинные
  слова. Текст выводится как обычный текст. Пустой комментарий не создаёт подсказку.

## Интеграция MCP в настройках (`021_mcp_settings_simplification`)

Блок «Интеграция MCP» на `/settings` загружает состояние отдельно от
справочника статусов. До первого выпуска и после отзыва доступна кнопка
«Создать токен». После выпуска или перевыпуска появляется одна полная ссылка
с кнопкой «Скопировать ссылку» справа. Ссылка даёт доступ к чтению и изменению
данных TeachLoom и показывается один раз. После скрытия ссылки, ухода со
страницы или перезагрузки для действующего токена видны дата выпуска и
действия «Перевыпустить» и «Отозвать». Оба действия требуют подтверждения
и сразу отключают прежнюю ссылку.

Передайте `NEXT_PUBLIC_MCP_BASE_URL` до `npm run build` или в аргументах сборки
Compose. Значение вшивается в клиентский бандл и применяется после пересборки.

- Явный базовый URL, например `https://mcp.example.com`, имеет приоритет.
  Указывайте его без `/mcp` и токена. Крайние пробелы и завершающие слеши
  удаляются.
- `auto` берёт протокол и доменное имя frontend без порта. Из
  `https://teachloom.devil-on-the-wheel.ru` получается
  `https://mcp.teachloom.devil-on-the-wheel.ru`. Префикс `mcp.` добавляется один
  раз. Действуют те же ограничения, что для `NEXT_PUBLIC_API_BASE_URL=auto`.
- Пустое или отсутствующее значение использует origin API с его протоколом,
  именем хоста и портом. Для API на `localhost`, `localhost.localdomain`,
  `127.0.0.1` или `[::1]` подставляется `http://127.0.0.1:8411`.

`e2e/settings.spec.ts` подменяет ответы `/auth/integration-token` тестовыми
значениями. Для другого адреса MCP задайте `PLAYWRIGHT_MCP_URL`.
