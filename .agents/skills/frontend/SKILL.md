---
name: frontend
description: Правила каркаса TeachLoom frontend (слои, стек, Ant Design, тесты). Использовать при работах в services/frontend и связанных compose/CORS/docs.
---

# Frontend TeachLoom

Канон для `services/frontend`. Тонкие адаптеры CLI только ссылаются сюда.
Подробности запуска — `docs/instructions/frontend.md`.

## Стек

Next.js App Router (`output: "standalone"`), React 19, TypeScript, ESLint, npm
(Node 26). UI kit — Ant Design (`@ant-design/nextjs-registry` + `antd`).
Валидация DTO — Zod. Календарь — FullCalendar 7 (`@fullcalendar/react@7.2.0`, только
подпути `@fullcalendar/react/*`; пакеты v6 не ставить). Tailwind не используется.
Порты: dev `3401`, container publish `3400`, backend API `8400`.

Примечание по версиям: `typescript` должен соответствовать `peerOptional`
версии `eslint-config-next` (сейчас `^6.0.3` для `eslint-config-next@16.5.3`).

## Слои

Каталоги: `src/app`, `src/features`, `src/api`, `src/hooks`, `src/types`,
`src/lib`, `src/ui` (+ `src/test` для helpers/MSW).

`src/app/layout.tsx` и соседние модули держат общую оболочку (`MainScreenLayout`)
и провайдеры (`AppProviders`). При смене маршрута меняется только содержимое.
Маршрут `src/app` монтирует страницу фичи; фича не импортирует маршруты.
В `src/features/<feature>` ровно четыре каталога, без файлов в корне:

- `app` — только `page.tsx`, возвращает один элемент фичи без оркестрации;
- `ui` — составные компоненты, получают состояние через локальные хуки;
- `hooks` — только локальные хуки состояния и запросов через сервисы;
- `services` — бизнес-логика и вызовы API через `apiFetch` с проверкой ответа
  Zod до передачи в UI. Проверяйте соответствие схемы DTO через `satisfies z.ZodType<Dto>`.
Вложенный маршрут той же фичи повторяет путь внутри `app` (например `src/features/schedule/app/templates/page.tsx` для `/schedule/templates`).

Общие слои не зависят от фич и маршрутов. Не создавать `shared`, `widgets`, `entities`.

- `api` — только HTTP-транспорт (`apiFetch`, разбор `detail`), без объявления
  и реэкспорта типов, бизнес-логики, React и UI. Уведомления показывает общий
  провайдер (`AppProviders` → `NotificationBridge`), при невалидном теле ошибки
  используйте безопасный запасной текст.
- `types` — только типы в тематических каталогах и файлах (DTO ресурсов,
  опции транспорта, ошибки, сортировка, фильтры). Использовать `import type`
  и `export type`, без исполняемого кода, значений и Zod.
- `hooks` — общие хуки (например `useSortCycle`), без оркестрации фич.
- `lib` — общие функции и чтение конфигурации (`getApiBaseUrl`, `notifications`),
  без React, UI и API.
- `ui` — только переиспользуемые примитивы Ant Design (`IconButton`, `LogicalBadge`,
  `NumericBadge`, `SortIndicator`, `filters/*`). Ни общие, ни составные
  компоненты не вызывают HTTP напрямую.

## CSR-only

Продуктовый UI — **всегда CSR**. Features/экраны с данными или интерактивом
рендерятся на клиенте (`"use client"` или эквивалент клиентского бандла).
Тонкий RSC-shell в `page`/`layout` **без** продуктового fetch допускается
как каркас маршрута (providers, metadata, монтирование client feature).

HTTP к backend — **только из браузера** через `src/api` (`apiFetch` и обёртки)
и `NEXT_PUBLIC_API_BASE_URL`. Не хардкодить base URL в components/hooks/features.

**Запрещено:**
- server-side `fetch` / загрузка продуктовых данных в `page`/`layout`/RSC;
- Route Handlers как BFF-прокси UI→backend ради экранов;
- SSR/RSC prefetch списков и экранов «для гидрации»;
- строить продуктовый UI как Server Components с серверной загрузкой данных.

## Конфиг API

База URL: env `NEXT_PUBLIC_API_BASE_URL` → `src/lib/config.ts` → `src/api/client.ts`.
В `config.ts` используйте статическое обращение `process.env.NEXT_PUBLIC_API_BASE_URL`,
чтобы Next.js корректно подставлял значение в клиентский бандл.
Уведомления по `detail`: `400`/`500` → error, `404` → warning (единый bridge).

## UI/API-контракты

UI-исполнение идёт через backend-роль пайплайна с явным write scope на
`services/frontend` (отдельная обязательная роль в DAG не нужна).

### Ошибки

Backend отдаёт только HTTP `400` / `404` / `500` с телом `{"detail": "..."}`.
Frontend показывает пользователю текст `detail` уведомлением:
- `400` и `500` — стиль ошибки (error, красная рамка);
- `404` — стиль предупреждения (warning, жёлтая рамка).

### Кнопки, tooltip, бейджи

Кнопки действий в UI (включая колонку «Действия») — иконки (`IconButton`).
При наведении — `tooltip` с текстом по месту/действию.
Бейджи:
- числовой (`NumericBadge`) — маленький кружок с числом справа сверху с небольшим
  перекрытием иконки;
- логический (`LogicalBadge`) — меняет окантовку и цвет значка на голубой, когда
  состояние «включено/есть».
Явное удаление — красная кнопка и подтверждение через `App.useApp().modal.confirm`.

### Сортировки

У колонки с сортировкой рядом с названием — `SortIndicator` с 3 позициями:
нейтраль / ASC / DESC (`useSortCycle`).

### Фильтры

Иконка фильтра у заголовка колонки открывает popover без заголовка:
- для текста — поле с placeholder «Поиск»; у даты и даты-времени — «От» и «До»;
  у мультивыбора — флажки;
- цвет иконки = `SortIndicator`: inactive `#bfbfbf`, active `#1677ff`;
- значение применяется live при вводе/изменении контрола (закрытие — клик снаружи
  или по иконке);
- текст — регистронезависимый поиск; debounce ≥250ms на стороне таблицы/feature;
- выбор (enum) — multi-select, логика «ИЛИ» (OR);
- дата / дата и время — от и до (`from` / `to`).
Колонка «Действия» без явной задачи не имеет ни сортировки, ни фильтров.

### Layout главного экрана

Навигация — только верхнее меню (`Layout.Header`), бокового меню нет. Порядок
слева направо: `<h1>` с полным логотипом (`next/image`, `alt="TeachLoom"`, ссылка
на `/`) → `nav` «Главное меню» (`Menu mode="horizontal"`) с пунктами «Проекты» (`/`),
«Расписание» (`/schedule`), «Ученики» (`/students`), «Настройки» (`/settings`) → слот действий
`.main-screen__actions-slot`, прижатый вправо (кнопка «Выйти» и будущие кнопки).
Верхнее меню фиксировано и не скроллится. Рабочая зона (`Layout.Content`)
занимает оставшуюся высоту: `100dvh`/`100vh`, верх `shrink-0`, зона
`flex: 1; min-height: 0`. Для таблиц — sticky header и скролл только у body.
Фавикон — только файловая конвенция Next.js (`src/app/icon.svg`, побайтная копия
`docs/branding/logo_mark.svg`), не nginx и не `metadata.icons`; полный логотип —
копия `docs/branding/logo_full.svg` в `public/brand/`.

## Тесты

Vitest + React Testing Library + jsdom; MSW — заготовка без live backend.
Команды проверки из `services/frontend`:
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`

Тесты размещайте рядом с модулями, но вне `app` фичи. Проверяйте оболочку,
UI, query, запросы, ошибки и отказ Zod на неверном ответе.

Playwright E2E (живой UI `:3400` + API `:8400`) — отдельно от Vitest:
`npx playwright install chromium` (один раз), затем `npm run test:e2e`.
Системные libs: `sudo npx playwright install-deps chromium` или локальный
`.playwright-syslibs` через `scripts/test-e2e.sh`. E2E не заменяет `npm test`
и обязательный rebuild контейнера.
E2E-спеки импортируют `test`/`expect` только из `e2e/support/fixtures` (маскирование секретов при падении), секреты вводят через `fillSecret`.

## Контейнеры

Отдельные `services/frontend/Dockerfile` и
`.docker-compose/docker-compose.frontend.yml`, сеть `teachloom_network`.
Каталог `services/frontend/public` должен существовать (держите `.gitkeep`),
так как `Dockerfile` копирует его в `runner`.
`NEXT_PUBLIC_API_BASE_URL` прокидывается в образ: Dockerfile `ARG`/`ENV` до
`npm run build`, compose — `build.args` + `environment` (default host
`http://127.0.0.1:8400`, не docker DNS backend).

**Обязательно после работ с frontend:** если менялся продуктовый код/статика/
Dockerfile/compose frontend, перед handoff в quality_gate пересоберите и
перезапустите контейнер для ручной проверки:

```bash
make fe-build && make fe
docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400
```

Запишите команды и exit code в brief (секция Backend). `npm test`/`lint`/
`typecheck` не заменяют пересборку контейнера.

## Протокол чтения

1. Этот skill и `docs/instructions/frontend.md`.
2. `## Handoff` и артефакты активного изменения OpenSpec из `read_scope`.
3. Пайплайн `.agents/skills/project-pipeline/SKILL.md` (роль backend/исполнитель).
