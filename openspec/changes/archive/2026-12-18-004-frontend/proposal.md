# Proposal

## Why

На backend уже реализованы два эндпоинта чтения проектов PresentationMaster (`GET /projects` и `GET /projects/{project_name}`), однако `services/frontend` пока содержит только пустой каркас с заглушкой «Раздел в разработке» и без навигации. Преподавателю нужен рабочий базовый интерфейс: левое сворачиваемое меню, переиспользуемый табличный каркас на всю высоту окна и экран списка проектов с просмотром полной карточки выбранного проекта.

## What Changes

- **Фактический baseline (до изменений)**:
  - `services/frontend` — Next.js `16.5.3` (App Router, `output: "standalone"`, CSR-only), React `19.3.1`, TypeScript `6.0.3`, Ant Design `6.7.4`, `@ant-design/icons` `6.3.4`, Zod `4.6.7`, Vitest `5.1.2`, Playwright `1.66.0`, без Tailwind.
  - `MainScreenLayout` отображает фиксированную верхнюю шапку с заголовком «TeachLoom» и пустым слотом `.main-screen__actions-slot`, а также рабочую область без бокового меню (в соответствии с неархивированным черновиком `001-init/specs/frontend-shell`).
  - `src/app/page.tsx` рендерит пустую заглушку `Empty` («Раздел в разработке»); `src/features/` пуст (только `.gitkeep`).
  - `src/api` содержит `apiFetch` и `parseErrorDetail`, которые уже маршрутизируют HTTP-ошибки (`404` → `warning`, `400`/`500` → `error`) через `AppProviders` → `NotificationBridge` с безопасным запасным текстом.
  - `src/ui/IconButton.tsx` оборачивает Ant Design `Button` в `Tooltip` и передаёт `...rest` поверх `type="text"`, что позволяет задавать `type="default"` и `type="primary"`.
  - Backend (`services/backend`) отдаёт `GET /projects` (`list[ProjectCard]`) и `GET /projects/{project_name}` (`ProjectDetail`, включая `changes`, без верхнеуровневого `sources`); `CORSMiddleware` уже разрешает origins `http://localhost:3400`, `http://127.0.0.1:3400`, `http://localhost:3401`, `http://127.0.0.1:3401` (проверено на живом `http://127.0.0.1:8400`).
- **Планируемые изменения**:
  - **Навигационная оболочка**: добавить в `MainScreenLayout` левое сворачиваемое меню Ant Design (`Layout.Sider` + `Menu`), способное разворачиваться с подписями и сворачиваться в иконки, с пунктом «Проекты» по умолчанию (активен на `/`). **BREAKING** относительно черновика `001-init/specs/frontend-shell` и тестов `MainScreenLayout.test.tsx`: ранее в оболочке явно запрещалось боковое меню (`aside`, `navigation`).
  - **Локализация провайдера Ant Design**: обернуть `App` в `ConfigProvider` с локалью `antd/locale/ru_RU` в `AppProviders`, чтобы системные подписи и пустые состояния компонентов Ant Design соответствовали `<html lang="ru">`.
  - **Layout табличных представлений**: добавить переиспользуемый примитив `TableViewLayout` в `src/ui` с фиксированной верхней областью для дополнительных действий и элементов управления, таблицей на всю оставшуюся высоту экрана (`flex: 1; min-height: 0`), закреплённой шапкой таблицы и вертикальным скроллом строго внутри тела таблицы.
  - **Фича проектов (`src/features/projects/{app,ui,hooks,services}`)**:
    - Добавить DTO-типы в `src/types/api/projects.ts` (`ProjectCardDto`, `ProjectDetailDto`, `ProjectChangeDto`) и Zod-схемы с `satisfies z.ZodType<...>` и сохранением дополнительных полей (`z.looseObject`).
    - Загружать список проектов через `GET /projects` в браузере (CSR-only) через `apiFetch` без фильтров, сортировок и пагинации.
    - Отображать колонки: «Наименование» (`name`, активная ссылка-заглушка без перехода и без открытия Drawer), «Описание» (`description`, простой текст с плейсхолдером `—` для пустой строки), «Действия» (активные иконочные кнопки-заглушки `IconButton` с tooltip: «Доступы» — secondary `type="default"` и иконка `KeyOutlined`, «Поделиться» — primary `type="primary"` и иконка `ShareAltOutlined`, без открытия Drawer).
    - При нажатии на строку таблицы открывать справа Ant Design `Drawer` шириной `50%` (`size="50%"` в Ant Design 6) со всей информацией из `GET /projects/{project_name}` (известные поля, история изменений `changes` в исходном порядке и любые дополнительные поля ответа), с состояниями загрузки, ошибки (с повтором), корректного закрытия и защитой от гонок запросов.
    - Подключить страницу фичи в корневом маршруте `src/app/page.tsx` вместо заглушки «Раздел в разработке».
  - **Тесты и журнал изменений**: обновить/добавить Vitest + RTL unit/интеграционные тесты и Playwright E2E smoke-тест; добавить запись в `docs/CHANGELOG.md` под верхний раздел `## Не выпущено` с сохранением всех правок baseline.
- **Изменения в backend не требуются**: маршруты, схемы и CORS для `3400`/`3401` уже готовы и проверены.

## Capabilities

### New Capabilities
- `frontend-navigation`: левое сворачиваемое главное меню Ant Design (`Layout.Sider` + `Menu`) в `MainScreenLayout` с пунктом «Проекты» по умолчанию и сохранением фиксированной верхней шапки «TeachLoom».
- `table-view-layout`: переиспользуемый layout табличных представлений с фиксированной верхней панелью действий/элементов управления, таблицей на всю оставшуюся высоту экрана, закреплённой шапкой и скроллом только внутри тела таблицы.
- `projects-ui`: CSR-экран и таблица проектов (без фильтров и сортировок), колонки «Наименование», «Описание», «Действия», Zod-валидация DTO по `GET /projects` и `GET /projects/{project_name}`, и правый Drawer на 50% ширины со всей информацией выбранного проекта.

### Modified Capabilities
<!-- Изменения в существующих main specs (openspec/specs/projects-read) не требуются. -->

## Impact

- **Затронутый код**: `services/frontend/src/{app,ui,types/api,features/projects}/**`, `services/frontend/e2e/smoke.spec.ts`.
- **Документация**: `docs/CHANGELOG.md` (только добавление пункта в верхнее «Не выпущено» с сохранением baseline-правок задачи `003`). `README.md` и `docs/instructions/frontend.md` менять не требуется.
- **API и backend**: `services/backend/**` не изменяется; используется существующий контракт `GET /projects` и `GET /projects/{project_name}` (HTTP `200`, `400`, `404`, `500` со строковым `detail`) и настроенный CORS.
- **Зависимости и инфраструктура**: новые npm-пакеты не требуются; `Makefile`, `services/backend/Makefile`, `Dockerfile` и `.docker-compose/*.yml` не изменяются. После реализации обязательна пересборка и перезапуск frontend-контейнера (`make fe-build && make fe`).
- **Вне области задачи**: фильтры и сортировки таблицы, пагинация, переходы по ссылке «Наименование», модальные окна/логика кнопок «Доступы» и «Поделиться», система авторизации/доступов, изменение backend.
