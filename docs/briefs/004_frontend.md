# Бриф: 004_frontend

## Общий контекст — владелец router
- Задача: `docs/tasks/004_frontend.md`; change: `004-frontend` (`openspec/changes/004-frontend/`).
- Область: начало реализации основного frontend (левое сворачиваемое главное меню Ant Design с пунктом «Проекты» по умолчанию, layout табличных представлений с фиксированной верхней областью действий, оставшейся высотой экрана, закреплённой шапкой и скроллом только тела таблицы, таблица проектов на основе доступных backend-эндпоинтов без фильтров и сортировок, Drawer справа на полэкрана при нажатии на запись со всей информацией из GET проекта, колонки: «Наименование» (ссылка-заглушка), «Описание» (текст), «Действия» (активные кнопки-заглушки: «доступы» secondary и «поделиться» primary с подобранными иконками)).
- Согласованные решения и ограничения:
  - Работа строго по `.agents/skills/project-pipeline/SKILL.md` и `.agents/skills/frontend/SKILL.md`, инструкции `docs/instructions/frontend.md`.
  - CSR-only, Ant Design (`@ant-design/nextjs-registry` + `antd`), Zod (`satisfies z.ZodType<Dto>`), без Tailwind, без BFF/server-side fetch.
  - Все артефакты OpenSpec на русском языке (структурные заголовки и `SHALL`/`MUST` — на английском).
  - Не менять и не откатывать исходный dirty diff и untracked-файлы задачи 003.
  - `Makefile` и `services/backend/Makefile` — read-only.
  - Не создавать commit, tag, новую ветку, не выполнять release/bump, не архивировать change и не синхронизировать main specs без отдельной прямой команды пользователя.
  - Не копировать и не переписывать generated OpenSpec skills.
  - При обновлении `docs/CHANGELOG.md` — только в верхнее «Не выпущено» (если потребуется, с сохранением существующих правок задачи 003).
- Исходная база (зафиксировано 2026-12-18):
  - HEAD: `233fc4d2ee00f7e79694eb2e4acd77b51bf20535`
  - `git status --porcelain=v1 -uall`:
    - ` M .gitignore` (sha256: `ed194fd0eb333339e1a970d515e587c99e720f343d9e11e31027c86789cf8ee5`)
    - ` M README.md` (sha256: `de74d61719ed4e2ec5d08b91a7c401410e33d78293c4dabed579e2894c5d8350`)
    - ` M docs/CHANGELOG.md` (sha256: `94cce31c4d6840862b445e7ffb40a44a51b283c1be87faf19c37750f296aae09`)
  - Контрольные суммы защищённых файлов:
    - `Makefile`: `8d63e195d8ab7e66c8813d07cb7bccd6e87ccbbf7db83b2a56314a950da463dd`
    - `services/backend/Makefile`: `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`
    - `services/backend/.env`: `3d4a9ad62df46b2194fca509893a58187d339ae0b682fc61cf323e331e8e34ae`
    - `.env`, `services/frontend/.env`, `services/frontend/.env.local`: отсутствуют на момент старта.
  - Прочие untracked-файлы в baseline (не трогать):
    - `docs/briefs/003_ifnrastructure_and_projects_cicd.md`
    - `docs/tasks/003_ifnrastructure_and_projects_cicd.md`
    - `docs/tasks/004_frontend.md`
    - `openspec/changes/003-infrastructure-and-projects-cicd/**`
- Окружение (проверено 2026-12-18 через `docker ps`):
  - `teachloom-backend-service`: Up (healthy), `0.0.0.0:8400->8000/tcp`
  - `teachloom-db`: Up, `0.0.0.0:5473->5432/tcp`
  - `teachloom-frontend-service`: Up, `0.0.0.0:3400->3400/tcp`
- Статус передачи и текущая роль: `completed` (синхронизировано, архивировано, закоммичено в `main` по прямой команде пользователя; выпуск/тег/push не запрашивались).

## Правила совместного заполнения
- Общий файл совпадает именем с задачей. Router создаёт заголовки до передачи.
- Каждый агент дополняет только свою секцию узким patch, не переписывает файл.
- Общий контекст изменяет только router; другие роли ссылаются на него и записывают новые решения у себя. Чужие результаты/статусы не исправляются молча.
- Работа идёт последовательно по DAG; при параллельной независимой работе владельцы секций всё равно различны. Конфликты согласует router.
- Каждый проход добавляется с датой и номером, прежние записи сохраняются.
- Отдельно отмечаются сделанное, план, наблюдения, команды и exit code. Не писать «тесты пройдены», если они не запускались; не копировать секреты.

## Router
### Проход 1 — 2026-12-18
- Маршрут: `router → planner → backend → quality_gate → PASS`.
- Создан brief `docs/briefs/004_frontend.md`, зафиксированы baseline (HEAD, `git status --porcelain=v1 -uall`, sha256 защищённых файлов, запущенные контейнеры).
- Делегирование `planner`:
  - Write scope: `openspec/changes/004-frontend/**` (используя существующие generated OpenSpec skills), секция `## Planner` в `docs/briefs/004_frontend.md`.
  - Входные файлы: `docs/tasks/004_frontend.md`, `docs/briefs/004_frontend.md`, `.agents/skills/project-pipeline/SKILL.md`, `.agents/skills/frontend/SKILL.md`, `docs/instructions/frontend.md`, `agents/planner.md`, `openspec/config.yaml`, `openspec/specs/**`, текущий код `services/frontend/**` и `services/backend/**` (только чтение для сверки контрактов эндпоинтов проектов).
  - Следующий ответственный: `planner`. Если реальных открытых вопросов нет, сразу переходим к `backend` после получения валидного change.

### Проход 2 — 2026-12-18
- Получен handoff от `planner` (Проход 1): статус `READY_FOR_BACKEND`, открытых вопросов к пользователю нет.
- По сообщению `planner`, change `004-frontend` валиден (`openspec status --change "004-frontend" && openspec validate 004-frontend --strict` → exit `0`, `4/4 artifacts complete`); независимая сверка `git status --porcelain=v1 -uall` и контрольных сумм защищённых файлов (`.gitignore`, `README.md`, `docs/CHANGELOG.md`, `Makefile`, `services/backend/Makefile`, `services/backend/.env`) подтвердила сохранность baseline. Агент `planner` закрыт.
- Автономный переход `planner → backend` (без остановки): делегирована реализация `004-frontend` (узкий профиль `agents/frontend.md` в роли `backend`).
- Write scope `backend` (строго):
  - `services/frontend/src/app/{AppProviders,MainScreenLayout,page}.tsx`, `services/frontend/src/app/main-screen-layout.css`, `services/frontend/src/app/{MainScreenLayout,page}.test.tsx`
  - `services/frontend/src/ui/{index.ts,TableViewLayout.tsx,table-view-layout.css,TableViewLayout.test.tsx}`
  - `services/frontend/src/types/ui/primitives.ts`, `services/frontend/src/types/api/projects.ts`
  - `services/frontend/src/features/projects/**`
  - `services/frontend/e2e/smoke.spec.ts`
  - `docs/CHANGELOG.md` (только вставка пункта `004_frontend` под верхнее `## Не выпущено`, с полным сохранением baseline-правок `003`)
  - `openspec/changes/004-frontend/tasks.md` (только отметка `[x]` после фактической проверки)
  - секция `## Backend` в `docs/briefs/004_frontend.md`
- Запрещено трогать: `services/backend/**`, `services/frontend/Dockerfile`, `.docker-compose/**`, `Makefile`, `services/backend/Makefile`, `.gitignore`, `README.md`, `docs/instructions/**`, `docs/briefs/003_*`, `openspec/changes/001-init/**`, `openspec/changes/003-*`, `openspec/specs/**`, generated OpenSpec skills.
- Следующий ответственный: `backend` (Проход 1). После реализации и проверок передать результат обратно `router` для запуска `quality_gate`.

### Проход 3 — 2026-12-18
- Предыдущий запуск `backend` (`01a28871-4c83-7ff2-8015-939b45105832`) завершился ошибкой `stream disconnected before completion` после прерывания хода. Агент закрыт.
- Проверка `git status --porcelain=v1 -uall` и контрольных сумм: все изменённые/созданные файлы `services/frontend/**` и `docs/CHANGELOG.md` находятся строго в рамках назначенного write scope `backend`; защищённые файлы (`.gitignore`, `README.md`, `Makefile`, `services/backend/Makefile`, `services/backend/.env`) полностью совпадают с baseline.
- Обнаружен новый сторонний untracked-файл `docs/tasks/005_teacher_access_system.md` — не входит в задачу `004_frontend`, сохранить нетронутым.
- Секция `## Backend` в brief пуста, все пункты `openspec/changes/004-frontend/tasks.md` имеют статус `[ ]`, контейнер `teachloom-frontend-service` ещё не пересобирался (`Up 16 hours`). Фоновых зависших процессов сборки/тестов нет.
- Перезапущен `backend` (Проход 2, профиль `agents/frontend.md`) с тем же write scope: принять/допроверить уже созданные файлы `004-frontend` (не откатывая их), исправить при необходимости расхождения или ошибки проверок, выполнить `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, пересобрать и перезапустить контейнер (`make fe-build && make fe`, проверить `port`), выполнить `npm run test:e2e`, отметить `[x]` в `tasks.md` и заполнить `## Backend` (`### Проход 1 — 2026-12-18` / по факту исполнения).
- Следующий ответственный: `backend`.

### Проход 4 — 2026-12-18
- Получен handoff от `backend` (`01a2889c-a304-74a2-b2a0-d0e731b2e5b2`, профиль frontend): статус `READY_FOR_GATE`. Агент закрыт.
- По сообщению `backend`, все 19 пунктов `tasks.md` выполнены, пройдены `npm run lint`, `npm run typecheck`, `npm test` (12 файлов, 52 теста), `npm run build`, пересобран и перезапущен контейнер (`make fe-build && make fe`, порт `0.0.0.0:3400`), пройден `npm run test:e2e` (2 passed). Дополнительно при допроверке `backend` исправил обрыв flex-цепочки `antd@6.7.4` в `services/frontend/src/ui/table-view-layout.css` (`.table-view__body .ant-table-wrapper > .ant-spin`) и усилил проверки скролла в `services/frontend/e2e/smoke.spec.ts`.
- Собственная проверка `router`: `git status --porcelain=v1 -uall` подтверждает, что все изменения `004_frontend` (10 tracked-файлов + 14 новых файлов + `tasks.md` + `brief`) строго в рамках назначенного write scope; контрольные суммы защищённых файлов (`.gitignore`, `README.md`, `Makefile`, `services/backend/Makefile`, `services/backend/.env`) совпадают с baseline; `docs/CHANGELOG.md` sha256 `f05cf0fd3c3c9d4fdb30e90c59e91925be43fa6e13349cd1100a8d7aed33b3d5`; в `tasks.md` отмечено `19` `[x]` и `0` `[ ]`; контейнер `teachloom-frontend-service` работает (`Up 2 minutes`, `0.0.0.0:3400->3400/tcp`).
- Зафиксировано появление извне дополнительных сторонних untracked-файлов параллельной задачи `005`: `docs/briefs/005_teacher_access_system.md` и `openspec/changes/005-teacher-access-system/.openspec.yaml` (в дополнение к `docs/tasks/005_teacher_access_system.md`). Они не относятся к `004_frontend` — не трогать и не считать нарушением scope `004_frontend`.
- Делегирование `quality_gate` (Проход 1) для независимой проверки:
  - Write scope: ТОЛЬКО секция `## Quality_gate` (`### Проход 1 — 2026-12-18`) в `docs/briefs/004_frontend.md`.
  - Входные файлы: `docs/tasks/004_frontend.md`, `openspec/changes/004-frontend/**`, `docs/briefs/004_frontend.md`, `.agents/skills/project-pipeline/SKILL.md`, `.agents/skills/frontend/SKILL.md`, `agents/quality_gate.md`, `docs/instructions/frontend.md`, `git diff`, все созданные/изменённые файлы `services/frontend/**` и `docs/CHANGELOG.md`.
  - Проверить независимо: соответствие задаче/change/spec deltas, OpenSpec validate, слои frontend (CSR-only, нет server-side fetch, `NEXT_PUBLIC_API_BASE_URL` без хардкода, структура `src/features/projects/{app,ui,hooks,services}` без файлов в корне, `app` только `page.tsx`, Zod `z.looseObject` + `satisfies z.ZodType<Dto>`, нет runtime в `src/types`, нет `apiFetch` в `ui`, `antd@6.7.4` без deprecated props), `docs/CHANGELOG.md` (сохранность baseline-правок `003`), сохранность baseline/Makefile/сторонних файлов `003` и `005`, отсутствие секретов, а также реально запустить `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, проверить публикацию/доступность пересобранного контейнера `:3400` и `npm run test:e2e`.
  - Следующий ответственный: `quality_gate` (Проход 1).

### Проход 5 — 2026-12-18
- Получен вердикт от `quality_gate` (`01a288a3-da41-77b0-942d-0cdd0f0acd72`, Проход 1): **PASS** (дефектов не обнаружено; отчёт записан в `## Quality_gate` → `### Проход 1 — 2026-12-18`). Агент закрыт.
- По сообщению `quality_gate`, независимо пройдены `openspec status`/`validate --strict`, `npm run lint`, `npm run typecheck`, `npm test` (12 файлов, 52 теста), `npm run build`, проверены свежесобранный образ `teachloom-frontend:latest` и контейнер `teachloom-frontend-service` (`0.0.0.0:3400`, `HTTP 200`), и `npm run test:e2e` (2 passed). Зафиксированы 4 минорных неблокирующих наблюдения (не дефекты, см. `## Quality_gate`).
- Собственная финальная сверка `router`: `git status --porcelain=v1 -uall` подтверждает, что `quality_gate` не менял продуктовые/документационные файлы (изменения `004_frontend` строго в рамках write scope); контрольные суммы защищённых файлов (`.gitignore`, `README.md`, `Makefile`, `services/backend/Makefile`, `services/backend/.env`) и `docs/CHANGELOG.md` (`f05cf0fd3c3c9d4fdb30e90c59e91925be43fa6e13349cd1100a8d7aed33b3d5`) совпадают; сторонние файлы параллельных задач `003` и `005` сохранены нетронутыми.
- Маршрут `router → planner → backend → quality_gate → PASS` завершён.
- Архивирование change `004-frontend`, синхронизация main specs, коммит, тег, создание ветки, выпуск версии и закрытие задачи **не выполнялись** и ожидают отдельной прямой команды пользователя.

### Проход 6 — 2026-12-18 (завершение: sync, archive, commit)
- Получена прямая команда пользователя: «Синхронизируй, архивируй, коммить».
- Проверены prerequisites (`completion` skill): фактический вердикт `PASS` в `## Quality_gate` (Проход 1), открытых дефектов нет (только 4 минорных неблокирующих наблюдения), текущая ветка `main`.
- **Синхронизация main specs (`openspec-sync-specs`):**
  - `openspec list --json` (exit `0`), `openspec status --change "004-frontend" --json` (exit `0`, `isComplete: true`), `openspec instructions archive --change "004-frontend" --json` (exit `0`), `openspec instructions specs --change "004-frontend" --json` (exit `0`);
  - созданы новые main specs по 3 delta specs (с заголовками `# <capability> Specification` и `## Requirements`, с дословным переносом `## Purpose`):
    - `openspec/specs/frontend-navigation/spec.md` (3 требования);
    - `openspec/specs/projects-ui/spec.md` (3 требования);
    - `openspec/specs/table-view-layout/spec.md` (2 требования);
  - `diff -u` между каждой delta и созданной main spec подтвердил различия только в заголовках `# Spec Delta` → `# <capability> Specification` и `## ADDED Requirements` → `## Requirements`;
  - `openspec validate --specs` (exit `0`) и `openspec validate --specs --strict` (exit `0`) → `Totals: 4 passed, 0 failed (4 items)` (`frontend-navigation`, `projects-read`, `projects-ui`, `table-view-layout`).
- **Архивирование (`openspec-archive-change`):**
  - проверено отсутствие `openspec/changes/archive/2026-12-18-004-frontend`; выполнен `mv /srv/TeachLoom/openspec/changes/004-frontend /srv/TeachLoom/openspec/changes/archive/2026-12-18-004-frontend` (exit `0`, включая `.openspec.yaml` и все артефакты);
  - `openspec list --specs` (exit `0`) → 4 main specs;
  - `openspec list --json` (exit `0`) → `004-frontend` отсутствует среди активных changes (остались `001-init`, `003-infrastructure-and-projects-cicd`, `005-teacher-access-system`);
  - `rg -n '004-frontend' --glob '!openspec/changes/archive/**' --glob '!docs/briefs/**'` (exit `0`) → 2 упоминания в `openspec/changes/005-teacher-access-system/design.md` (текстовые ссылки на согласованность архитектуры, битых файловых ссылок нет).
- **Версионирование (`versioning`):** выпуск не запрошен; изменения оставлены в `docs/CHANGELOG.md` под `## Не выпущено`, bump версии не выполнялся.
- **Коммит (`completion`):**
  - состояние change: **синхронизирован и архивирован** (`openspec/changes/archive/2026-12-18-004-frontend/`);
  - выполняется один обычный commit в текущей ветке `main` с явным перечнем файлов `004-frontend`: 9 изменённых файлов `services/frontend/**`, 14 новых файлов `services/frontend/**`, 6 строк блока `004_frontend` в `docs/CHANGELOG.md` (проиндексированы частично через `git apply --cached`, без 5 строк задачи `003`), 3 новых main specs `openspec/specs/{frontend-navigation,projects-ui,table-view-layout}/spec.md`, архив `openspec/changes/archive/2026-12-18-004-frontend/**` (7 файлов), `docs/tasks/004_frontend.md` и этот бриф `docs/briefs/004_frontend.md`;
  - исходный dirty diff задачи `003` (`.gitignore`, `README.md`, 5 строк в `docs/CHANGELOG.md`, `docs/briefs/003_*`, `docs/tasks/003_*`, `openspec/changes/003-infrastructure-and-projects-cicd/**`), файлы параллельной задачи `005` (`docs/tasks/005_*`, `docs/briefs/005_*`, `openspec/changes/005-teacher-access-system/**`) и `openspec/changes/001-init` не затрагивались и в коммит не включены;
  - хэш создаваемого коммита не может быть записан внутрь самого себя (чтобы не оставлять бриф в dirty-состоянии и не делать второй коммит) — итоговый SHA-1 сообщён в ответе пользователю;
  - неразрешённые и невыполненные действия: bump версии, release commit, создание git-тега, смена ветки, `git push`.

## Planner
### Проход 1 — 2026-12-18
- **Прочитано и проверено (только чтение):**
  - Правила и задачи: `.agents/skills/project-pipeline/SKILL.md`, `agents/planner.md`, `.agents/skills/frontend/SKILL.md`, `docs/instructions/frontend.md`, `docs/tasks/004_frontend.md`, `docs/briefs/004_frontend.md`, `.agents/skills/openspec-propose/SKILL.md`, `openspec/config.yaml`, `openspec/specs/projects-read/spec.md`, `openspec/changes/001-init/specs/frontend-shell/spec.md`.
  - Backend: `services/backend/src/main.py`, `settings.py`, `api/projects.py`, `core/schemas/baseschema.py`, `core/schemas/api/projects.py`, `core/services/projects_service.py`. Файлы `.env` не читались и не печатались.
  - Frontend: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.mts`, `playwright.config.ts`, `eslint.config.mjs`, `Dockerfile`, `.docker-compose/docker-compose.frontend.yml`, `src/app/{layout,page,AppProviders,MainScreenLayout}.tsx`, `src/app/{main-screen-layout,globals}.css`, `src/app/{MainScreenLayout,page}.test.tsx`, `src/api/{index,client,errors}.ts`, `src/lib/{config,notifications}.ts`, `src/ui/{index,IconButton}.tsx`, `src/types/{api,ui}/*.ts`, `src/test/{setup,msw}.ts`, `e2e/smoke.spec.ts`, `docs/CHANGELOG.md`, `README.md`.
  - Проверены установленные версии пакетов и экспорты/deprecation в `node_modules`: `next@16.5.3`, `react@19.3.1`, `typescript@6.0.3`, `antd@6.7.4` (`Drawer`: `width` и `destroyOnClose` deprecated → использовать `size="50%"` и `destroyOnHidden`; `Alert`: `message` deprecated → использовать `title`; локаль `antd/locale/ru_RU` доступна), `@ant-design/icons@6.3.4` (`ProjectOutlined`, `MenuFoldOutlined`, `MenuUnfoldOutlined`, `KeyOutlined`, `ShareAltOutlined` присутствуют), `zod@4.6.7` (`z.looseObject` доступен).
  - Живые HTTP-проверки backend (`http://127.0.0.1:8400`):
    - `curl -sS -i -H "Origin: http://127.0.0.1:3400" http://127.0.0.1:8400/projects` → exit `0`, HTTP `200`, `access-control-allow-origin: http://127.0.0.1:3400`, возвращён массив из 5 проектов (`ProjectCard`).
    - `curl -sS -i -H "Origin: http://127.0.0.1:3401" http://127.0.0.1:8400/projects/cn_2026-12-16_new_year_kitchen` → exit `0`, HTTP `200`, `access-control-allow-origin: http://127.0.0.1:3401`, возвращён `ProjectDetail` с `changes`.
- **Фактический baseline (отдельно от плана):**
  - `MainScreenLayout` — фиксированная верхняя шапка «TeachLoom» + слот `.main-screen__actions-slot` + рабочая зона без бокового меню (в `MainScreenLayout.test.tsx` и неархивированном `001-init/specs/frontend-shell` явно проверяется отсутствие `aside`/`navigation`).
  - `src/app/page.tsx` рендерит заглушку `Empty` («Раздел в разработке»); `src/features/` содержит только `.gitkeep`.
  - `AppProviders` монтирует `App` и `NotificationBridge` без `ConfigProvider locale={ruRU}`.
  - `apiFetch` и `parseErrorDetail` уже маршрутизируют HTTP `404` → `warning`, `400`/`500` → `error` через `NotificationBridge`.
  - `IconButton` рендерит `Tooltip` + `Button type="text"` с `...rest` после `type="text"` (позволяет переопределять `type="default"` и `type="primary"` без правки самого компонента).
  - Backend (`ProjectsService`, зависимость `ProjectsReaderProtocol` без БД): `GET /projects` (`list[ProjectCard]`) и `GET /projects/{project_name}` (`ProjectDetail`); поля `project_name`, `name`, `description`, `created_at`, `updated_at` — обязательные `str` (не nullable, `description` может быть `""`), `changes` — обязательный `list[ProjectChange]` (`dt: str`, `description: str`), все схемы с `extra="allow"`, без верхнеуровневого `sources`. Ошибки — `400`/`404`/`500` со строковым `detail`, без `422`. CORS уже разрешает `3400`/`3401` (`localhost` и `127.0.0.1`). **Изменения в backend не требуются.**
- **План и ключевые решения:**
  - Оболочка (`MainScreenLayout`): под фиксированной верхней шапкой «TeachLoom» добавить горизонтальный `Layout` с `Layout.Sider` (`collapsible`, `trigger={null}`, `theme="light"`, `width={220}`, `collapsedWidth={64}`), `<nav aria-label="Главное меню">` + `Menu` (`key="projects"`, `ProjectOutlined`, `<Link href="/">Проекты</Link>`, `selectedKeys` по `usePathname()`), и доступной кнопкой сворачивания внизу сайдера (`MenuFoldOutlined`/`MenuUnfoldOutlined`, `aria-label`, `aria-expanded`). Заголовок «TeachLoom» не пересоздаётся при переключении меню и смене содержимого.
  - Провайдеры (`AppProviders`): обернуть `App` в `ConfigProvider locale={ruRU}`.
  - Табличный каркас (`src/ui/TableViewLayout.tsx` + CSS, `TableViewLayoutProps` в `src/types/ui/primitives.ts`): фиксированный верхний `toolbar` (`flex-shrink: 0`) и область таблицы (`flex: 1; min-height: 0; overflow: hidden`) с CSS flex-цепочкой для Ant Design `Table` (`scroll={{ y: "100%" }}`), чтобы шапка колонок была закреплена, а вертикальный скролл был только у `.ant-table-body`.
  - Фича `src/features/projects/{app,ui,hooks,services}` (без файлов в корне фичи, CSR-only):
    - `src/types/api/projects.ts` — только типы (`export type`) `ProjectChangeDto`, `ProjectCardDto`, `ProjectDetailDto` с `[key: string]: unknown`.
    - `services/projects.ts` — `z.looseObject(...)` + `satisfies z.ZodType<Dto>`, `fetchProjects(signal?)` и `fetchProjectDetail(projectName, signal?)` с `encodeURIComponent(projectName)` через `apiFetch`; при отказе Zod — ошибка + `notifyApiError(500, ...)`.
    - `hooks/useProjectsList.ts` и `hooks/useProjectDetail.ts` — `AbortController` (отмена/защита от гонок), игнорирование `AbortError`, сброс при `null`, без дублирования toast для `ApiClientError`, метод `reload`.
    - `ui/ProjectsTable.tsx` — `rowKey="project_name"`, `pagination={false}`, без фильтров и сортировок; 3 колонки: «Наименование» (`Typography.Link href="#"` с `preventDefault` + `stopPropagation`), «Описание» (текст, `—` при пустой строке), «Действия» (`Space` с `stopPropagation`, активные `IconButton`: «Доступы» `type="default"` + `KeyOutlined` и «Поделиться» `type="primary"` + `ShareAltOutlined`).
    - `ui/ProjectDetailDrawer.tsx` — `Drawer` `placement="right"`, `size="50%"`, `destroyOnHidden`; состояния загрузки (`Spin`), ошибки (`Alert title={error}` + «Повторить»), отображения всех полей (`project_name`, `name`, `description`, `created_at`, `updated_at`, секция «Дополнительные поля» при наличии, секция «История изменений» в исходном порядке либо `Empty`).
    - `app/page.tsx` возвращает только `<ProjectsScreen />`; `src/app/page.tsx` монтирует `<ProjectsPage />`.
  - Документация: обновить только `docs/CHANGELOG.md` (точечно добавить пункт `004_frontend` под верхнее `## Не выпущено`, сохранив baseline-правки `003`). `README.md` и `docs/instructions/frontend.md` не требуют изменений.
  - Соотношение с `001-init`: в `004-frontend` созданы отдельные capabilities (`frontend-navigation`, `table-view-layout`, `projects-ui`), не конфликтующие по именам с `001-init/specs/frontend-shell`; замещение ограничения «без бокового меню» явно зафиксировано в `proposal.md` и `design.md`.
- **Созданные артефакты OpenSpec:**
  - `openspec/changes/004-frontend/.openspec.yaml`
  - `openspec/changes/004-frontend/proposal.md`
  - `openspec/changes/004-frontend/design.md`
  - `openspec/changes/004-frontend/tasks.md`
  - `openspec/changes/004-frontend/specs/frontend-navigation/spec.md`
  - `openspec/changes/004-frontend/specs/table-view-layout/spec.md`
  - `openspec/changes/004-frontend/specs/projects-ui/spec.md`
- **Проверки OpenSpec (команды и exit code):**
  - `openspec --version && openspec list --json` → exit `0` (`2.4.1`, root `/srv/TeachLoom`).
  - `openspec list --specs` → exit `0` (только `projects-read`).
  - `openspec instructions create --json` → exit `0`.
  - `openspec new change "004-frontend" && openspec status --change "004-frontend" --json` → exit `0`.
  - `openspec status --change "004-frontend" && openspec validate 004-frontend --strict` → exit `0` (`Progress: 4/4 artifacts complete`, `Change '004-frontend' is valid`).
- **Рекомендуемый write scope для `backend`:**
  - `services/frontend/src/app/{AppProviders,MainScreenLayout,page}.tsx`, `services/frontend/src/app/main-screen-layout.css`, `services/frontend/src/app/{MainScreenLayout,page}.test.tsx`
  - `services/frontend/src/ui/{index.ts,TableViewLayout.tsx,table-view-layout.css,TableViewLayout.test.tsx}`
  - `services/frontend/src/types/ui/primitives.ts`, `services/frontend/src/types/api/projects.ts`
  - `services/frontend/src/features/projects/**`
  - `services/frontend/e2e/smoke.spec.ts`
  - `docs/CHANGELOG.md` (только вставка под верхнее `## Не выпущено`, без правок строк `003`/`002`/`001`)
  - `openspec/changes/004-frontend/tasks.md` (только отметка выполненных чекбоксов `[x]` после фактической проверки)
  - секция `## Backend` в `docs/briefs/004_frontend.md`
  - **Не трогать:** `services/backend/**`, `services/frontend/Dockerfile`, `.docker-compose/**`, `Makefile`, `services/backend/Makefile`, `.gitignore`, `README.md`, `docs/instructions/**`, `docs/briefs/003_*`, `openspec/changes/001-init/**`, `openspec/changes/003-*`, `openspec/specs/**`.
- **Порядок реализации:** строго по группам `1 → 2 → 3 → 4` в `openspec/changes/004-frontend/tasks.md`.
- **Измеримые критерии готовности (DoD):**
  1. Все задачи `1.1–4.5` в `openspec/changes/004-frontend/tasks.md` выполнены и отмечены `[x]`.
  2. В `services/frontend`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` — все с exit code `0`.
  3. Пересобран и перезапущен контейнер: `make fe-build && make fe` (exit `0`), проверен порт `docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400`.
  4. Пройден Playwright E2E `cd services/frontend && npm run test:e2e` (exit `0`) против живых `:3400` и `:8400` (подтверждает меню, таблицу, отсутствие скролла документа, отсутствие конфликта кликов, Drawer `50%` со всеми полями и отсутствие `pageerror`).
  5. Подтверждены CSR-only (нет server-side `fetch`/BFF), слои фичи (ровно 4 каталога в `src/features/projects/`), отсутствие deprecated `Drawer.width`/`Drawer.destroyOnClose`/`Alert.message`, сохранность baseline-правок и защищённых файлов, отсутствие секретов.
  6. Секция `## Backend` в `docs/briefs/004_frontend.md` заполнена с фактическими командами, exit code и результатами.
- **Открытые вопросы / блокеры:** нет.
- **Статус и handoff:** `READY_FOR_BACKEND` → передать `backend` через `router`.

## Backend
### Проход 1 — 2026-12-18
- **Контекст:** продолжение и завершение прерванного запуска `backend` (узкий профиль `agents/frontend.md`) поверх сохранённых файлов в `services/frontend/**` и `docs/CHANGELOG.md` без откатов. Выполнена полная сверка со спеками `openspec/changes/004-frontend/{proposal,design,tasks,specs/**}.md`, прогон всех проверок, инспекция реальной геометрии скролла в Chromium, исправление найденного дефекта `antd@6.7.4`, пересборка контейнера и финальный E2E-прогон.
- **Изменённые файлы (всего 10 + `tasks.md` + `docs/briefs/004_frontend.md`):**
  - `services/frontend/src/app/AppProviders.tsx` — добавлена обёртка `ConfigProvider locale={ruRU}` поверх `App` с сохранением `NotificationBridge`.
  - `services/frontend/src/app/MainScreenLayout.tsx`, `services/frontend/src/app/main-screen-layout.css` — добавлен горизонтальный `Layout` под фиксированной верхней шапкой «TeachLoom», левый сворачиваемый `Layout.Sider` (`width={220}`, `collapsedWidth={64}`, `trigger={null}`, `theme="light"`), `<nav aria-label="Главное меню">` + `Menu` с активным по умолчанию пунктом «Проекты» (`ProjectOutlined`, `<Link href="/">`, `usePathname()`) и доступной кнопкой сворачивания/разворачивания (`MenuFoldOutlined`/`MenuUnfoldOutlined`, `aria-label`, `aria-expanded`).
  - `services/frontend/src/app/MainScreenLayout.test.tsx` — обновлён под проверку сворачиваемого меню, активного пункта «Проекты», переключения `aria-expanded`/`ant-layout-sider-collapsed` и сохранения узла заголовка «TeachLoom».
  - `services/frontend/src/app/page.tsx`, `services/frontend/src/app/page.test.tsx` — корневой маршрут монтирует `ProjectsPage` без повторной оболочки.
  - `services/frontend/src/types/ui/primitives.ts` — добавлен тип `TableViewLayoutProps`.
  - `services/frontend/src/ui/index.ts` — экспортирован `TableViewLayout`.
  - `services/frontend/e2e/smoke.spec.ts` — обновлён под проверку меню, 3 колонок, отсутствия сортировок/фильтров/пагинации, отсутствия открытия Drawer по клику на ссылку и кнопки действий, открытия Drawer `50%` справа со всеми полями и отсутствия `pageerror`; при допроверке усилены ассерты скролла и неподвижности шапки таблицы/toolbar/header при `height: 360`.
  - `docs/CHANGELOG.md` — точечно добавлен пункт `004_frontend` сразу под верхним `## Не выпущено` с полным сохранением baseline-правок `003_ifnrastructure_and_projects_cicd` и остальной истории.
  - `openspec/changes/004-frontend/tasks.md` — отмечены `[x]` пункты `1.1–4.5` после фактической проверки.
  - `docs/briefs/004_frontend.md` — добавлен данный отчёт в секцию `## Backend`.
- **Созданные файлы (всего 14):**
  - `services/frontend/src/ui/TableViewLayout.tsx`, `services/frontend/src/ui/table-view-layout.css`, `services/frontend/src/ui/TableViewLayout.test.tsx` — переиспользуемый табличный каркас (фиксированный `toolbar`, `flex: 1; min-height: 0; overflow: hidden`, flex-цепочка для `Ant Design Table`).
  - `services/frontend/src/types/api/projects.ts` — только типы (`export type`) `ProjectChangeDto`, `ProjectCardDto`, `ProjectDetailDto` с `[key: string]: unknown`.
  - `services/frontend/src/features/projects/app/page.tsx` — единственный файл в `app/`, возвращает `<ProjectsScreen />`.
  - `services/frontend/src/features/projects/services/projects.ts`, `services/frontend/src/features/projects/services/projects.test.ts` — Zod-схемы `z.looseObject` + `satisfies z.ZodType<Dto>`, `fetchProjects`/`fetchProjectDetail` через `apiFetch` с `encodeURIComponent`, `notifyApiError(500, ...)` при отказе Zod.
  - `services/frontend/src/features/projects/hooks/useProjectsList.ts`, `services/frontend/src/features/projects/hooks/useProjectDetail.ts`, `services/frontend/src/features/projects/hooks/projectsHooks.test.ts` — CSR-хуки с `AbortController`, защитой от гонок, сбросом при `null`, без дублирования toast для `ApiClientError`, с `reload`.
  - `services/frontend/src/features/projects/ui/ProjectsTable.tsx`, `services/frontend/src/features/projects/ui/ProjectDetailDrawer.tsx`, `services/frontend/src/features/projects/ui/ProjectsScreen.tsx`, `services/frontend/src/features/projects/ui/ProjectsScreen.test.tsx` — таблица из 3 колонок (без фильтров/сортировок/пагинации, `stopPropagation`/`preventDefault`, `IconButton` «Доступы» `default` + `KeyOutlined` и «Поделиться» `primary` + `ShareAltOutlined`) и правый `Drawer` `size="50%"`, `destroyOnHidden`, `Alert` с `title` (без deprecated props `antd@6.7.4`), со всеми полями, `changes` и доп. полями.
- **Что было исправлено при допроверке:**
  - При инспекции живого UI в Chromium (`1280x360`, 5 проектов от `:8400`) выявлено, что в `antd@6.7.4` обёртка `Spin` внутри `.ant-table-wrapper` имеет класс `ant-spin` вместо `ant-spin-nested-loading` из v5, из-за чего flex-цепочка обрывалась (`bodyScrollH: 671`, `bodyClientH: 671`, `bodyScrollTop: 0` — тело таблицы обрезалось вместо прокрутки).
  - В `services/frontend/src/ui/table-view-layout.css` добавлен селектор `.table-view__body .ant-table-wrapper > .ant-spin` в общую flex-цепочку (с сохранением `.ant-spin-nested-loading`).
  - В `services/frontend/e2e/smoke.spec.ts` убрано ослабленное условие `if (scrollInfo.scrollHeight > scrollInfo.clientHeight)`: теперь тест строго проверяет `clientHeight < 360`, `scrollHeight > clientHeight`, реальное увеличение `scrollTop` и неизменность `getBoundingClientRect().top` у `.ant-table-header`, `.table-view__toolbar` и `.main-screen__top`.
  - После исправления и пересборки контейнера в `1280x360` подтверждено: `bodyScrollH: 671`, `bodyClientH: 147`, `bodyScrollTop: 200`, `hdrTopBefore: 133`, `hdrTopAfter: 133`, `docScrollH: 360`, `docClientH: 360`, предупреждений/ошибок в консоли `0`.
- **Выполненные команды и результаты (финальный прогон после исправления):**
  - `cd services/frontend && npm run lint` → exit `0` (ошибок ESLint нет).
  - `cd services/frontend && npm run typecheck` → exit `0` (`tsc --noEmit` без ошибок).
  - `cd services/frontend && npm test` → exit `0` (`Test Files 12 passed (12)`, `Tests 52 passed (52)`).
  - `cd services/frontend && npm run build` → exit `0` (Next.js `16.5.3` Turbopack, маршруты `○ /` и `○ /_not-found`).
  - `make fe-build` → exit `0` (образ `teachloom-frontend:latest` собран).
  - `make fe` → exit `0` (контейнер `teachloom-frontend-service` пересоздан и запущен).
  - `docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400` → exit `0` (`0.0.0.0:3400`).
  - `cd services/frontend && npm run test:e2e` → exit `0` (`2 passed (2.8s)` против живых `:3400` и `:8400`).
  - (До исправления CSS также прогонялись `lint`/`typecheck`/`test`/`build` и `make fe-build && make fe` и `test:e2e` — все завершались с exit `0`, но ручная проверка геометрии в Playwright выявила обрыв flex-цепочки `ant-spin`, после чего правка была внесена и весь цикл повторен.)
- **Проверка архитектуры и правил:**
  - CSR-only: единственный `fetch(` в `services/frontend/src/` находится в `src/api/client.ts:32`; server-side `fetch` и BFF Route Handlers отсутствуют.
  - Слои `src/features/projects/`: ровно 4 каталога (`app`, `hooks`, `services`, `ui`), файлов в корне нет; `app/` содержит только `page.tsx`. Каталоги `shared`/`widgets`/`entities` отсутствуют.
  - `src/types/`: только `export type` / `import type`, runtime-код отсутствует.
  - Прямые вызовы `apiFetch` в `src/features/projects/ui/` отсутствуют.
  - Deprecated props `antd@6.7.4` (`Drawer.width`, `destroyOnClose`, `Alert.message`) не используются.
  - Проверка секретов в `services/frontend/src/` и `services/frontend/e2e/`: совпадений не найдено.
- **Сохранность baseline и защищённых файлов (sha256 сверены с разделом `Общий контекст`):**
  - `.gitignore`: `ed194fd0eb333339e1a970d515e587c99e720f343d9e11e31027c86789cf8ee5` (совпадает).
  - `README.md`: `de74d61719ed4e2ec5d08b91a7c401410e33d78293c4dabed579e2894c5d8350` (совпадает).
  - `Makefile`: `8d63e195d8ab7e66c8813d07cb7bccd6e87ccbbf7db83b2a56314a950da463dd` (совпадает).
  - `services/backend/Makefile`: `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594` (совпадает).
  - `services/backend/.env`: `3d4a9ad62df46b2194fca509893a58187d339ae0b682fc61cf323e331e8e34ae` (совпадает; содержимое не выводилось).
  - `.env`, `services/frontend/.env`, `services/frontend/.env.local`: отсутствуют.
  - `services/backend/**`, `services/frontend/Dockerfile`, `.docker-compose/**`, `docs/instructions/**`, `openspec/changes/001-init/**`, `openspec/changes/003-*`, `openspec/specs/**`, `docs/briefs/003_*`, `docs/tasks/003_*` не изменялись.
  - Сторонние untracked-файлы `docs/tasks/005_teacher_access_system.md` и `docs/briefs/005_teacher_access_system.md` (появился в рабочей копии извне) сохранены нетронутыми.
- **Риски и наблюдения:**
  - В `e2e/smoke.spec.ts` проверка прокрутки тела таблицы при `height: 360` предполагает наличие достаточного числа строк в живом API для переполнения (на текущих 5 проектах `scrollHeight=671 > clientHeight=147`). Если в будущем в тестовом окружении окажется 1 проект с коротким описанием, тест может потребовать либо мок/фикстуру, либо меньшую высоту viewport.
  - В `AppProviders.tsx` оставлена исходная строка baseline `notification.error({ message: detail })` / `notification.warning({ message: detail })` (вне объёма изменений `1.1`); предупреждений в консоли браузера при нормальной работе не зафиксировано.
  - В `git status` помимо файлов `004` и baseline `003` присутствует сторонний untracked-файл `docs/briefs/005_teacher_access_system.md` (рядом с `docs/tasks/005_teacher_access_system.md`), его следует сохранить при следующих шагах.
- **Что не проверялось:**
  - Визуальный просмотр человеком (ручная оценка верстки пользователем) и поведение при `projects.length === 1` на живом backend.
  - Работа `smoke.spec.ts` при `project_name`, содержащем кавычки/пробелы, на живом backend (кодирование `encodeURIComponent` покрыто unit-тестом `services/projects.test.ts`).
- **Статус и handoff:** `READY_FOR_GATE` → передать в `quality_gate` через `router`.

## Quality_gate
### Проход 1 — 2026-12-18
- **Вердикт:** **PASS** (принято к следующей команде; архивирование change `004-frontend`, синхронизация main specs, коммит, тег, ветка, релиз и закрытие задачи **не выполнялись**).
- **Объём проверки:** независимая проверка фактического кода, `git diff`, OpenSpec-артефактов, защищённых файлов, живого контейнера `:3400` и всех тестовых/сборочных команд после handoff от `backend` (Проход 1). Разделено с отчётом коллеги: все выводы ниже основаны на собственных запусках `quality_gate`.
- **Выполненные команды и результаты:**
  - `git rev-parse HEAD` → exit `0` (`233fc4d2ee00f7e79694eb2e4acd77b51bf20535`, совпадает с baseline).
  - `git status --porcelain=v1 -uall` (до и после проверок) → exit `0` (строго 10 изменённых tracked-файлов `004_frontend` + 14 созданных в `services/frontend/**` + артефакты `openspec/changes/004-frontend/**` + `docs/{tasks,briefs}/004_frontend.md`; лишних артефактов от `npm run build`/`test:e2e` не появилось; baseline `003` и сторонние untracked-файлы `005` не затронуты).
  - `sha256sum .gitignore README.md Makefile services/backend/Makefile services/backend/.env` → exit `0`:
    - `.gitignore`: `ed194fd0eb333339e1a970d515e587c99e720f343d9e11e31027c86789cf8ee5` (совпадает);
    - `README.md`: `de74d61719ed4e2ec5d08b91a7c401410e33d78293c4dabed579e2894c5d8350` (совпадает);
    - `Makefile`: `8d63e195d8ab7e66c8813d07cb7bccd6e87ccbbf7db83b2a56314a950da463dd` (совпадает);
    - `services/backend/Makefile`: `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594` (совпадает);
    - `services/backend/.env`: `3d4a9ad62df46b2194fca509893a58187d339ae0b682fc61cf323e331e8e34ae` (совпадает; содержимое не читалось и не выводилось).
  - `ls -la .env services/frontend/.env services/frontend/.env.local` → все три файла отсутствуют.
  - `sha256sum docs/CHANGELOG.md` → `f05cf0fd3c3c9d4fdb30e90c59e91925be43fa6e13349cd1100a8d7aed33b3d5`; `git diff docs/CHANGELOG.md` подтверждает точечную вставку блока `004_frontend` под верхним `## Не выпущено` с полным сохранением baseline-правок `003` (`+11` строк, `0` удалений, без release/bump).
  - `openspec status --change "004-frontend"` → exit `0` (`Progress: 4/4 artifacts complete`).
  - `openspec validate 004-frontend --strict` → exit `0` (`Change '004-frontend' is valid`).
  - Проверка чекбоксов `openspec/changes/004-frontend/tasks.md` → `19` `[x]`, `0` `[ ]`; все 19 пунктов сопоставлены с фактическим кодом.
  - `cd /srv/TeachLoom/services/frontend && npm run lint` → exit `0` (`eslint .`, без ошибок и предупреждений).
  - `cd /srv/TeachLoom/services/frontend && npm run typecheck` → exit `0` (`tsc --noEmit`, без ошибок).
  - `cd /srv/TeachLoom/services/frontend && npm test` → exit `0` (`Test Files 12 passed (12)`, `Tests 52 passed (52)`).
  - `cd /srv/TeachLoom/services/frontend && npm run build` → exit `0` (Next.js `16.5.3` Turbopack, маршруты `○ /` и `○ /_not-found`).
  - `docker ps -a`, `docker inspect teachloom-frontend:latest`, `docker inspect teachloom-frontend-service` → exit `0`: образ `sha256:041639d36dd6c4c6d8df45bad458d83ecde1e873914809a782a90dfed4a08dac` создан `2026-12-18T13:09:33+03:00` (после правок `table-view-layout.css` `13:08:51+03:00` и `smoke.spec.ts` `13:08:57+03:00`), контейнер `teachloom-frontend-service` запущен из того же образа (`Created=2026-12-18T10:09:35Z` / `13:09:35+03:00`, `Status=running`).
  - `docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400` → exit `0` (`0.0.0.0:3400`).
  - `curl -sS -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:3400/` → exit `0` (`HTTP 200`).
  - `cd /srv/TeachLoom/services/frontend && npm run test:e2e` → exit `0` (`2 passed (2.7s)` против живых `:3400` и `:8400`).
- **Проверка чеклиста (`agents/quality_gate.md` п. 11 и `.agents/skills/frontend/SKILL.md`):**
  - **Baseline и write scope:** `services/backend/**`, `Dockerfile`, `.docker-compose/**`, `docs/instructions/**`, `openspec/specs/**`, `openspec/changes/001-init/**`, `openspec/changes/003-*`, `docs/{tasks,briefs}/003_*` и оба `Makefile` не изменялись. В ходе проверки отмечено появление извне untracked-файла параллельной задачи `openspec/changes/005-teacher-access-system/design.md` (помимо ранее зафиксированных `docs/tasks/005_*`, `docs/briefs/005_*`, `openspec/changes/005-teacher-access-system/**`) — не тронут и не относится к scope `004_frontend`.
  - **CSR-only и конфиг API:** единственный `fetch(` в `services/frontend/src/` находится в `src/api/client.ts:32`; Route Handlers (`route.*`) отсутствуют; `NEXT_PUBLIC_API_BASE_URL` в продуктовом коде читается только в `src/lib/config.ts:5` (без хардкода base URL в components/hooks/features).
  - **Слои:** в `src/features/projects/` ровно 4 каталога (`app`, `hooks`, `services`, `ui`), файлов в корне нет; `app/` содержит только `page.tsx`, возвращающий `<ProjectsScreen />`; каталоги `shared`/`widgets`/`entities` отсутствуют. Продуктовый код фичи не импортирует `src/app/*`; общие слои (`api`, `types`, `ui`, `lib`, `hooks`) не импортируют `features` и `app`.
  - **Типы и `src/api`:** в `src/types/api/projects.ts` и `src/types/ui/primitives.ts` только `import type`/`export type`, без runtime-кода, значений и Zod; у DTO (`ProjectChangeDto`, `ProjectCardDto`, `ProjectDetailDto`) есть `[key: string]: unknown`. В `src/api/` нет объявлений и реэкспортов типов.
  - **Сверка с backend-контрактом:** поля `ProjectCardDto`, `ProjectDetailDto`, `ProjectChangeDto` точно соответствуют `services/backend/src/core/schemas/api/projects.py` (`ProjectCard`, `ProjectDetail`, `ProjectChange`, `extra="allow"`, без `sources`).
  - **Сервис `src/features/projects/services/projects.ts`:** схемы `z.looseObject(...)` + `satisfies z.ZodType<Dto>`, `encodeURIComponent(projectName)`, передача `signal`, `notifyApiError(500, ...)` при провале `safeParse`, без дублирования toast для `ApiClientError` (уведомление показывает `apiFetch`).
  - **Хуки `src/features/projects/hooks/*`:** `AbortController` при размонтировании, перезапуске и смене `projectName`, игнорирование `AbortError` (плюс проверка `controller.signal.aborted`), корректный сброс при `null`, защита от гонок и повторная загрузка при повторном открытии того же проекта.
  - **UI `src/features/projects/ui/*`:** прямых HTTP-вызовов нет. `ProjectsTable.tsx` — `rowKey="project_name"`, `pagination={false}`, `scroll={{ y: "100%" }}`, без фильтров/сортировок; 3 колонки («Наименование» — ссылка-заглушка `preventDefault` + `stopPropagation`, «Описание» — текст / `—`, «Действия» — `onCell` и `Space` с `stopPropagation`, активные `IconButton` «Доступы» `type="default"` + `KeyOutlined` и «Поделиться» `type="primary"` + `ShareAltOutlined`). `ProjectDetailDrawer.tsx` — `placement="right"`, `size="50%"`, `destroyOnHidden`, `Alert` с `title` (без deprecated `width`/`destroyOnClose`/`message`), состояния загрузки/ошибки (с «Повторить»)/данных, вывод всех 5 основных полей, «Дополнительные поля» при наличии, «История изменений» в исходном порядке с доп. полями или `Empty` «История изменений пуста».
  - **Оболочка и layout:** `AppProviders.tsx` оборачивает `App` в `ConfigProvider locale={ruRU}` с сохранением `NotificationBridge`. `MainScreenLayout.tsx` + `main-screen-layout.css` — фиксированная шапка «TeachLoom» без пересоздания, горизонтальный `Layout`, `Layout.Sider` (`collapsible`, `trigger={null}`, `theme="light"`, `width={220}`, `collapsedWidth={64}`), `<nav aria-label="Главное меню">` + `Menu` (первый пункт «Проекты», `ProjectOutlined`, `<Link href="/">`, активный ключ через `usePathname()`), кнопка с `MenuFoldOutlined`/`MenuUnfoldOutlined`, `aria-label`, `aria-expanded`, `overflow: hidden` на корне и рабочей зоне. `TableViewLayout.tsx` + `table-view-layout.css` — фиксированный `toolbar` (`flex-shrink: 0`), `flex: 1; min-height: 0; overflow: hidden`, flex-цепочка для `antd@6.7.4` (включая `.ant-table-wrapper > .ant-spin` и `.ant-spin-nested-loading`), закреплённая `.ant-table-header` и вертикальный скролл только у `.ant-table-body`.
  - **Тесты и E2E:** unit/интеграционные тесты проверяют реальное поведение (MSW + реальный `AppProviders` в `ProjectsScreen.test.tsx`), включая отказ Zod, HTTP `400`/`404`/`500`, сетевой сбой, пустые списки/`changes`, `stopPropagation`, ширину/положение Drawer, `AbortController` и защиту от гонок. `e2e/smoke.spec.ts` проверяет реальный скролл `.ant-table-body` и неподвижность `.ant-table-header`/`.table-view__toolbar`/`.main-screen__top` при `1280x360`, а также отсутствие `pageerror`.
  - **Секреты и комментарии:** секретов не обнаружено; пересказа кода и устаревших этапов в комментариях нет.
- **Минорные неблокирующие наблюдения (не дефекты, не блокируют `PASS`):**
  1. `services/frontend/src/app/AppProviders.tsx:14,17`: в `antd@6.7.4` (`node_modules/antd/es/notification/interface.d.ts:40-41`) свойство `ArgsProps.message` помечено `@deprecated Please use title instead`. Эти строки относятся к исходному baseline (в diff не менялись) и находятся вне объёма задачи `1.1`; стоит заменить `message` → `title` в отдельной технической правке.
  2. `services/frontend/src/app/MainScreenLayout.tsx:24-34`: в `resolveSelectedKeys` обе ветки `if` и fallback возвращают `["projects"]`, что соответствует `design.md` для текущего единственного раздела, но при добавлении новых разделов меню fallback стоит заменить на `[]`.
  3. `services/frontend/src/features/projects/ui/ProjectsScreen.test.tsx:5`: интеграционный тест импортирует `AppProviders` из `@/app/AppProviders` (ради локали `ru_RU` и `App`). Продуктовый код `src/features/projects/**` импортов `@/app` не содержит; при расширении тестового набора можно вынести обёртку рендера в `src/test/`.
  4. `services/frontend/e2e/smoke.spec.ts:110`: строгая проверка `scrollHeight > clientHeight` при `height: 360` зависит от достаточного числа строк в живом API `:8400` (подтверждается на текущих данных; при 1 короткой записи потребует фикстуры/мока или меньшей высоты viewport).
- **Статус и handoff:** `PASS` → вернуть `router`. Архивирование, синхронизация main specs, коммит/тег/релиз и закрытие задачи не выполнялись и требуют отдельной прямой команды пользователя.
