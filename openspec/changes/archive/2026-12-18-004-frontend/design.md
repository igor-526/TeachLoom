# Design

## Context

Мотивация и границы описаны в `proposal.md`. Ниже зафиксированы технические решения для реализации в `services/frontend` с учётом правил `.agents/skills/frontend/SKILL.md` и фактического контракта `services/backend`.

**Фактический контракт backend (проверено по коду и живому `http://127.0.0.1:8400`, 2026-12-18):**
- `GET /projects` (`services/backend/src/api/projects.py:list_projects`) — без query-параметров; возвращает `200 OK` и `list[ProjectCard]`, отсортированный по возрастанию `project_name` (строковая сортировка с учётом регистра).
- `GET /projects/{project_name}` (`services/backend/src/api/projects.py:get_project`) — без query-параметров; возвращает `200 OK` и `ProjectDetail`. В URL-пути `project_name` должен кодироваться через `encodeURIComponent(projectName)`.
- DTO (`services/backend/src/core/schemas/api/projects.py`, `BaseSchema` + `ConfigDict(extra="allow")`):
  - `ProjectCard`: обязательные `project_name: str`, `name: str` (не обязательно уникально), `description: str` (не nullable, но может быть пустой строкой `""`), `created_at: str`, `updated_at: str`, плюс произвольные дополнительные поля (без верхнеуровневых `sources` и `changes`).
  - `ProjectChange`: обязательные `dt: str`, `description: str`, плюс произвольные дополнительные поля.
  - `ProjectDetail`: наследует `ProjectCard` и добавляет обязательное поле `changes: list[ProjectChange]` (может быть `[]`, исходный порядок без сортировки и преобразования дат).
- Ошибки (`services/backend/src/main.py`): только `400`, `404`, `500` с телом `{"detail": "..."}` (без `422` и traceback при любом `DEBUG`).
- CORS (`services/backend/src/settings.py`): `DEFAULT_CORS_ORIGINS` уже содержит `http://localhost:3401`, `http://127.0.0.1:3401`, `http://localhost:3400`, `http://127.0.0.1:3400` (`allow_methods=["*"]`, `allow_headers=["*"]`, `allow_credentials=False`). Живая проверка подтвердила `access-control-allow-origin` для `http://127.0.0.1:3400` и `http://127.0.0.1:3401`. **Изменения в backend не требуются.**

**Установленные версии пакетов (baseline):** `next@16.5.3`, `react@19.3.1`, `typescript@6.0.3`, `antd@6.7.4`, `@ant-design/icons@6.3.4`, `zod@4.6.7`, `vitest@5.1.2`, `@playwright/test@1.66.0`, `msw@3.0.11`.

## Goals / Non-Goals

**Goals:**
- Сохранить строгую архитектуру слоёв `services/frontend`: `src/app`, `src/features/projects/{app,ui,hooks,services}`, `src/ui`, `src/types`, `src/api`, `src/lib` (без `shared`, `widgets`, `entities` и без файлов в корне `src/features/projects/`).
- Сохранить строгий режим CSR-only: все запросы к backend идут только из браузера через `apiFetch` и `NEXT_PUBLIC_API_BASE_URL`, без server-side `fetch` и BFF Route Handlers.
- Обеспечить переиспользуемость табличного каркаса (`TableViewLayout`) для будущих экранов.
- Избежать deprecated API в `antd@6.7.4` (использовать `Drawer` с `size="50%"` и `destroyOnHidden` вместо `width` и `destroyOnClose`).
- Обеспечить надёжную валидацию DTO через Zod 4 (`z.looseObject` + `satisfies z.ZodType<Dto>`) и защиту от гонок запросов.

**Non-Goals:**
- Реализация фильтров, сортировок, поиска и пагинации в таблице проектов.
- Реализация маршрутизации перехода по ссылке «Наименование» и бизнес-логики/модалок для «Доступы» и «Поделиться».
- Сохранение состояния `collapsed` бокового меню в `localStorage` или URL (достаточно локального React-состояния с начальным `false` — развёрнуто).
- Изменение `services/backend/**`, `Dockerfile`, `.docker-compose/*.yml`, `Makefile`, `README.md`, `docs/instructions/frontend.md`.

## Decisions

### 1. Композиция `MainScreenLayout` с `Layout.Sider` + `Menu`
- **Решение**: оставить `.main-screen` вертикальным flex-контейнером `height: 100vh; height: 100dvh; overflow: hidden`.
  - Верхний `<header className="main-screen__top" data-testid="main-screen-top">` остаётся фиксированным (`flex-shrink: 0`) на всю ширину окна с `<Typography.Title level={2}>TeachLoom</Typography.Title>` и слотом `.main-screen__actions-slot`.
  - Под шапкой размещается горизонтальный `<Layout className="main-screen__body">` (`flex: 1; min-height: 0; overflow: hidden; flex-direction: row`).
  - Внутри него слева — `<Layout.Sider collapsible collapsed={collapsed} trigger={null} theme="light" width={220} collapsedWidth={64} className="main-screen__sider">` (использовать `data-testid="main-screen-sider"`).
  - Внутри `Layout.Sider` — flex-колонка на всю высоту:
    - `<nav aria-label="Главное меню">` с `<Menu mode="inline" selectedKeys={selectedKeys} items={...} />`, где первый пункт: `key: "projects"`, `icon: <ProjectOutlined />`, `label: <Link href="/">Проекты</Link>`. Активный ключ определяется по `usePathname()` из `next/navigation` (для `"/"` и `"/projects"` → `["projects"]`, по умолчанию `["projects"]`).
    - Внизу сайдера — кнопка переключения состояния `<Button type="text" ... />` (или `<IconButton>`) с иконкой `MenuFoldOutlined` (когда развёрнуто) / `MenuUnfoldOutlined` (когда свёрнуто), `aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}`, `aria-expanded={!collapsed}`, `data-testid="main-screen-sider-toggle"`.
  - Справа от сайдера — `<Layout.Content className="main-screen__table-zone" data-testid="main-screen-table-zone" aria-label="Рабочая область">` (`flex: 1; min-height: 0; min-width: 0; overflow: hidden; display: flex; flex-direction: column`).
- **Почему `trigger={null}` + отдельная кнопка**: встроенный trigger `Layout.Sider` рендерится как `<div>` без русскоязычного `aria-label` и `aria-expanded`. Отдельная кнопка внизу сайдера визуально совпадает со стандартным `Layout.Sider`, но корректна для клавиатуры, скринридеров и тестов.
- **Альтернатива**: поместить кнопку сворачивания в верхнюю шапку перед «TeachLoom» — отклонено, чтобы не менять визуальный ритм шапки с заголовком; оставить встроенный trigger — отклонено из-за доступности.
- **Альтернатива**: расположить `Layout.Sider` на всю высоту окна (включая шапку) — отклонено, так как `.agents/skills/frontend/SKILL.md` требует фиксированный верхний блок с заголовком «TeachLoom» без пересоздания при смене содержимого.

### 2. Локализация Ant Design в `AppProviders`
- **Решение**: обернуть `<App>` в `<ConfigProvider locale={ruRU}>` (импорт `ruRU from "antd/locale/ru_RU"`).
- **Почему**: `<html lang="ru">`, а компоненты `Table` (пустое состояние, подсказки) и `Drawer` (кнопка закрытия) из коробки используют английские строки без `ConfigProvider`.

### 3. Переиспользуемый `TableViewLayout` и скролл только тела таблицы
- **Решение**: создать `src/ui/TableViewLayout.tsx` + `src/ui/table-view-layout.css`, экспортировать из `src/ui/index.ts`, пропсы описать в `src/types/ui/primitives.ts`:
  - `toolbar?: ReactNode` — фиксированная верхняя область (`flex-shrink: 0`, `data-testid="table-view-toolbar"`), в которую экран проектов передаёт заголовок «Проекты» (`Typography.Title level={4}`) и зарезервированный слот для будущих кнопок/контролов.
  - `children: ReactNode` — область таблицы (`flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column`, `data-testid="table-view-body"`).
  - В CSS (`table-view-layout.css`) для вложенной таблицы Ant Design выстраивается непрерывная flex-цепочка на всю доступную высоту:
    - `.table-view__body .ant-table-wrapper`, `.ant-spin-nested-loading`, `.ant-spin-container`, `.ant-table`, `.ant-table-container` получают `display: flex; flex-direction: column; flex: 1; min-height: 0; height: 100%; overflow: hidden;`.
    - `.ant-table-header` получает `flex-shrink: 0;`.
    - `.ant-table-body` получает `flex: 1; min-height: 0; overflow-y: auto !important; max-height: none !important;`.
  - В `ProjectsTable` передавать `scroll={{ y: "100%" }}` (и при необходимости `x: "max-content"`), `pagination={false}`, `rowKey="project_name"`.
- **Почему**: передача `scroll={{ y: "100%" }}` заставляет Ant Design `Table` разделить разметку на неподвижный `.ant-table-header` и прокручиваемый `.ant-table-body`, а CSS flex-цепочка растягивает таблицу ровно на оставшуюся высоту без расчётов через `ResizeObserver` и без скачков при ресайзе. Вертикальный скроллбар появляется строго у тела таблицы; шапка колонок закреплена.
- **Альтернатива**: `sticky` без `scroll.y` внутри `overflow-y: auto` — отклонено, потому что полоса прокрутки тогда захватывает и шапку таблицы. JS-замер через `ResizeObserver` — оставляется как запасной вариант на случай, если при ручной/E2E проверке выявится особенность `antd@6.7.4` (в `table-view-layout.css` можно проверить фактический рендер).

### 4. Слои, DTO и Zod-валидация фичи `projects`
- **Типы** (`src/types/api/projects.ts`, только `export type`, без runtime-кода и Zod):
  ```ts
  export type ProjectChangeDto = {
    dt: string;
    description: string;
    [key: string]: unknown;
  };

  export type ProjectCardDto = {
    project_name: string;
    name: string;
    description: string;
    created_at: string;
    updated_at: string;
    [key: string]: unknown;
  };

  export type ProjectDetailDto = ProjectCardDto & {
    changes: ProjectChangeDto[];
  };
  ```
- **Сервис** (`src/features/projects/services/projects.ts`):
  - В `zod@4.6.7` использовать `z.looseObject(...)` (аналог `.passthrough()`), чтобы не терять дополнительные поля (`extra="allow"` на backend), и проверять соответствие DTO через `satisfies z.ZodType<ProjectChangeDto>`, `satisfies z.ZodType<ProjectCardDto>`, `satisfies z.ZodType<ProjectDetailDto>`.
  - `fetchProjects(signal?: AbortSignal): Promise<ProjectCardDto[]>` → `apiFetch<unknown>("/projects", { signal })` → `z.array(ProjectCardSchema).safeParse(raw)`.
  - `fetchProjectDetail(projectName: string, signal?: AbortSignal): Promise<ProjectDetailDto>` → `apiFetch<unknown>(`/projects/${encodeURIComponent(projectName)}`, { signal })` → `ProjectDetailSchema.safeParse(raw)`.
  - При провале `safeParse` выбрасывать ошибку (например, `new Error("Некорректный формат данных от сервера")`) и вызывать `notifyApiError(500, message)` — `apiFetch` на HTTP `200` уведомление не шлёт, поэтому пользователь всё равно увидит toast и inline-сообщение.
- **Хуки** (`src/features/projects/hooks/`):
  - `useProjectsList.ts`: загружает список при монтировании, управляет `projects`, `loading`, `error`, `reload`. При размонтировании/повторном вызове отменяет предыдущий запрос через `AbortController` и игнорирует `AbortError`.
  - `useProjectDetail.ts`: принимает `projectName: string | null`, управляет `project`, `loading`, `error`, `reload`. При `projectName === null` сбрасывает `project` и `error` в `null` и `loading` в `false`. При смене `projectName` немедленно отменяет предыдущий запрос через `AbortController`, сбрасывает старые данные (чтобы в Drawer не мелькал предыдущий проект) и запускает новый.
  - **Обработка ошибок без дублирования уведомлений**: если пойманная ошибка — `ApiClientError`, `apiFetch` уже показал уведомление (`404` → `warning`, `400`/`500` → `error`); хук лишь сохраняет `error.detail` в состояние. Если ошибка — сетевой сбой (`fetch` rejected, не `AbortError`) или другая ошибка, хук сохраняет безопасный текст («Не удалось загрузить данные. Попробуйте ещё раз.») и при необходимости вызывает `notifyApiError(500, ...)` (если уведомление ещё не было показано сервисом, например через флаг или отдельный `InvalidResponseError` в сервисе).
- **UI** (`src/features/projects/ui/`):
  - `ProjectsScreen.tsx` (`"use client"`): связывает `useProjectsList`, `selectedProject` (`{ projectName: string; name: string } | null`), `useProjectDetail`, `TableViewLayout`, `ProjectsTable`, `ProjectDetailDrawer`.
  - `ProjectsTable.tsx` (`"use client"`): Ant Design `Table<ProjectCardDto>` с тремя колонками:
    1. **«Наименование»** (`dataIndex: "name"`): `<Typography.Link href="#" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>{text.trim() ? text : record.project_name}</Typography.Link>`.
    2. **«Описание»** (`dataIndex: "description"`): простой текст `{text.trim() ? text : "—"}`.
    3. **«Действия»** (`key: "actions"`, фиксированная компактная ширина, например `120`): `<Space size="small" onClick={(e) => e.stopPropagation()}>` с двумя активными `IconButton` из `@/ui`:
       - `<IconButton tooltip="Доступы" icon={<KeyOutlined />} type="default" onClick={(e) => e.stopPropagation()} />` (secondary в терминах Ant Design — `type="default"` с рамкой);
       - `<IconButton tooltip="Поделиться" icon={<ShareAltOutlined />} type="primary" onClick={(e) => e.stopPropagation()} />` (primary — сплошная синяя кнопка).
       - Переиспользуем `src/ui/IconButton.tsx` без модификации, поскольку он уже применяет `...rest` поверх `type="text"`.
    - `onRow={(record) => ({ onClick: () => onSelectProject(record), style: { cursor: "pointer" } })}`.
    - Вся ячейка «Действия» останавливает всплытие (`onClick={(e) => e.stopPropagation()}`), чтобы клик между кнопками также не открывал Drawer.
  - `ProjectDetailDrawer.tsx` (`"use client"`):
    - `<Drawer open={open} placement="right" size="50%" destroyOnHidden onClose={onClose} title={project?.name || initialTitle || "Карточка проекта"}>`.
    - Состояние загрузки: центрированный `<Spin />` (при `loading`).
    - Состояние ошибки: `<Alert type="error" showIcon title={error} action={<Button size="small" onClick={onReload}>Повторить</Button>} />`.
    - Состояние данных:
      - `<Descriptions bordered column={1} size="small">` с полями: «Идентификатор (папка)» (`project_name`), «Наименование» (`name`), «Описание» (`description.trim() || "—"`), «Создан» (`created_at`), «Обновлён» (`updated_at`).
      - Секция «Дополнительные поля» (рендерится только если есть ключи вне `["project_name", "name", "description", "created_at", "updated_at", "changes"]`): вывод каждого ключа и значения (строки/числа/булевы — текстом, `null`/`undefined` — `—`, объекты/массивы — `<pre>{JSON.stringify(value, null, 2)}</pre>`).
      - Секция «История изменений»: заголовок и список `changes` в исходном порядке (без сортировки и форматирования `dt`). Если `changes.length === 0` — `<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="История изменений пуста" />`. Для каждой записи — `dt`, `description` и любые дополнительные поля записи (если есть).
- **Точка входа фичи** (`src/features/projects/app/page.tsx`):
  - `"use client"`, единственная строка рендера: `return <ProjectsScreen />;` (без оркестрации и локального состояния, строго по `.agents/skills/frontend/SKILL.md`).
- **Корневой маршрут** (`src/app/page.tsx`):
  - `"use client"` (или тонкий RSC без `fetch`), импортирует `ProjectsPage` из `@/features/projects/app/page` и возвращает `<ProjectsPage />`.

### 5. Влияние на существующие тесты и черновик `001-init`
- В `services/frontend/src/app/MainScreenLayout.test.tsx` ранее был тест «не рендерит боковое меню» (проверял отсутствие `aside`, `.ant-layout-sider`, `navigation`) — он обновляется на проверку наличия сворачиваемого бокового меню, пункта «Проекты» по умолчанию, переключения `collapsed` и сохранения узла заголовка «TeachLoom».
- `services/frontend/src/app/page.test.tsx` обновляется с проверки `home-empty` на проверку монтирования `ProjectsPage` без повторной оболочки.
- `services/frontend/e2e/smoke.spec.ts` обновляется: проверяет заголовок «TeachLoom», наличие и сворачивание/разворачивание меню, пункт «Проекты», загрузку таблицы с 3 колонками (на живом API `:8400`), отсутствие скролла у документа, отсутствие открытия Drawer при клике на ссылку «Наименование» и кнопки «Доступы» / «Поделиться», открытие Drawer справа на 50% при клике на строку и отображение данных `GET /projects/{project_name}`.
- Исходный неархивированный `openspec/changes/001-init/**` не редактируется (вне scope).

## Risks / Trade-offs

- **[CSS flex-высота `.ant-table-body` в `antd@6.7.4`]** → При изменении DOM-структуры Ant Design `Table` `scroll={{ y: "100%" }}` может вести себя иначе, чем в v5. Mitigation: проверить геометрию скролла в Playwright E2E на живом контейнере (включая прокрутку при искусственно уменьшенном viewport); при необходимости заменить `y: "100%"` на расчёт высоты через `ResizeObserver` внутри `TableViewLayout` без смены публичного API.
- **[Конфликт `usePathname()` в Vitest]** → В unit-тестах `MainScreenLayout.test.tsx` Next.js `next/navigation` может требовать мок `usePathname`. Mitigation: замокать `next/navigation` в тесте `MainScreenLayout.test.tsx` (возвращать `"/"`).
- **[`IconButton` с `type="default"` и `type="primary"`]** → `IconButton` передаёт `...rest` после `type="text"`, поэтому переопределение работает в React, но важно покрыть это тестом (`ant-btn-default` / `ant-btn-primary`) и не менять существующее поведение `IconButton` по умолчанию (`type="text"`).
- **[Конкурентные клики по строкам и повторная загрузка]** → Быстрый клик по двум строкам подряд мог бы перезаписать Drawer устаревшим ответом. Mitigation: `AbortController` в `useProjectDetail` и `useProjectsList` + сброс состояния при смене `projectName` и при закрытии.
- **[Защита baseline dirty diff в `docs/CHANGELOG.md`]** → В `docs/CHANGELOG.md` уже есть незакоммиченные правки задачи `003`. Mitigation: вставить блок `004_frontend` строго точечным патчем сразу под `## Не выпущено`, не изменяя существующие строки `003`/`002`/`001`.
- **[Отсутствие обновления `001-init`]** → В `openspec/changes/001-init/specs/frontend-shell` остаётся прежняя формулировка «без бокового меню». Mitigation: зафиксировано в `proposal.md` и `design.md`; для `004-frontend` использованы отдельные capabilities (`frontend-navigation`, `table-view-layout`, `projects-ui`), не конфликтующие по именам с `001-init`.
