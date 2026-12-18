# Бриф: 008_table_improve

## Общий контекст — владелец router
- Задача: `docs/tasks/008_table_improve.md`; change: `008-table-improve`.
- Область (из постановки):
  1. Заголовок «Проекты»: кнопка сброса фильтров справа (`danger`, `outlined`, иконка фильтров, текст «Сбросить», tooltip «Сбросить все фильтры», сбрасывает фильтры и сортировки, `disabled` если ничего не применено).
  2. Drawer проекта и работа с датой: backend отдаёт даты в UTC; в `meta` проектов должен обязательно храниться часовой пояс (проверить скиллы `PresentationMaster`); вывод дат через общий преобразователь в библиотеке: `Сегодня в HH:MM`, `Вчера в HH:MM`, `Завтра в HH:MM`, `dd.mm.yyyy HH:MM`.
  3. Таблица проектов: фильтрация и сортировка строго на backend; общий хелпер обрезки текста в библиотеке (при превышении последний символ заменяется на `...`, tooltip с полным текстом при обрезке); новая первая колонка «Язык» (из имени папки/идентификатора по маске: «Не определено»/`""`, «Английский»/`"EN"`, «Китайский»/`"CN"`, множественный фильтр ИЛИ, сортировка ASC/DESC, tooltip); «Наименование» (фильтр регистронезависимой регуляркой, ASC/DESC, обрезка до 50); «Описание» (фильтр регистронезависимой регуляркой, ASC/DESC, обрезка до 90); «Действия» без изменений.
- Запреты:
  - Не откатывать и не изменять исходный dirty diff и untracked файлы (`docs/briefs/007_deploy.md`, `docs/instructions/deploy.md`, `openspec/changes/007-deploy/tasks.md`, `docs/tasks/008_table_improve.md`).
  - Не менять оба `Makefile` (`Makefile`, `services/backend/Makefile`) без прямой просьбы пользователя.
  - Не копировать и не переписывать generated OpenSpec skills.
  - Не архивировать change, не выполнять финальную sync main specs, bump, commit, tag, push, выпуск или закрытие без отдельной прямой команды пользователя.
  - Не выводить секреты и содержимое `.env`.
  - Не добавлять `PUT`/`PATCH`, не добавлять `environment:` в `.docker-compose/docker-compose.backend.yml`.
- Исходная база (2026-12-18):
  - HEAD: `ed32262f68d21b9703130f4b1ffd3fbd5cdc6ac3` (ветка `main`, up to date with `origin/main`).
  - `git status --porcelain=v1 -uall`:
    - ` M docs/briefs/007_deploy.md`
    - ` M docs/instructions/deploy.md`
    - ` M openspec/changes/007-deploy/tasks.md`
    - `?? docs/tasks/008_table_improve.md`
  - `openspec list --json`: активен один завершённый change `007-deploy` (15/15, не трогать).
  - SHA-256 защищённых файлов:
    - `Makefile` — `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`
    - `services/backend/Makefile` — `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`
    - `AGENTS.md` — `c241cb89066dece5f538bcf0c71811001dea1ef281e95755175d062f329d7630`
    - `docs/briefs/007_deploy.md` — `2e613b8115b44daa191ba8eb370f4c7b8784c8a4c7cdb142af736c69e4033085`
    - `docs/instructions/deploy.md` — `c807928a072af8096d0cc24887a14dc473b7bca449963702720c6195b9bd7066`
    - `openspec/changes/007-deploy/tasks.md` — `0f8819f9be7c0b201f65bad6b46add134d1b58fe43a6c1708dcf9fb0a1d2b6fa`
    - `docs/tasks/008_table_improve.md` — `4dd6040874cf246f3766ed1c5e66d9b5cea3a35f392b4d03888993de1fdaf6f0`
- Актуализация базы (2026-12-18, после Прохода 1 `planner`): `HEAD` перешёл на `af6cd293ea2e3ced8dcb3bdefcd7b148a785610b` (`Sync and archive 007-deploy`), `git status --porcelain=v1 -uall`: только `?? docs/briefs/008_table_improve.md` и `?? docs/tasks/008_table_improve.md`; `007-deploy` архивирован (`openspec list --json` пуст).
- Согласованные решения пользователя (2026-12-18, `1A, 2A, 3B, 4A`, возражений по дефолтам нет):
  - **1A (даты и часовой пояс):** требовать `Z` или `±HH:MM` внутри строк дат (`created_at`, `updated_at`, `changes[].dt`); наивные даты без смещения отклонять как повреждённые (пропуск в списке, `500` в карточке); backend отдаёт UTC с `Z`; UI показывает в локальном часовом поясе браузера. Правка `PresentationMaster` не требуется.
  - **2A (маска языка):** `^eng_` → `"EN"`, `^cn_` → `"CN"` (регистронезависимо), остальное → `""` («Не определено»).
  - **3B (семантика обрезки):** уложить в лимит `<= max` — `text.slice(0, max - 3) + "..."` (например, для `max=50` и строки длины `51`: 47 символов + `...` = 50).
  - **4A (сортировка):** одиночная (`sort_by=language|name|description`, `sort_dir=asc|desc`); колонка «Язык» сортируется по русскому названию (`Английский`, `Китайский`, `Не определено`).
  - Дефолты из Прохода 1 `planner` приняты без изменений.
- Статус: `RELEASED` (`0.1.1`, 2026-12-18; change синхронизирован, архивирован в `openspec/changes/archive/2026-12-18-008-table-improve/` и закоммичен в `376ea2a`, тег `0.1.1`).

## Правила совместного заполнения
- Каждый агент дополняет только свою секцию узким patch, не переписывает файл и не стирает старые проходы/чужие записи.
- Общий контекст изменяет только `router`.
- Каждый проход добавляется с датой и номером.
- Указывать фактические команды, exit code и результаты; разделять собственные проверки и сообщения коллег.

## Router
### Проход 1 — 2026-12-18
- Маршрут: `router → planner → backend → quality_gate`.
- Read-only сбор baseline и `openspec list --json` выполнен (root `/srv/TeachLoom`).
- Создан бриф `docs/briefs/008_table_improve.md` со структурой секций.
- Назначенный write scope для `planner`:
  - `openspec/changes/008-table-improve/**`
  - секция `## Planner` в `docs/briefs/008_table_improve.md`
- Передача: делегирование `planner` через нативный инструмент субагентов (`multi_agent_v1__spawn_agent`).

### Проход 2 — 2026-12-18
- Получен отчёт `planner` (субагент `01a28a37-285e-7de3-8f4c-947820411645` / `Aquinas`): change `008-table-improve` не создавался до согласования 4 открытых вопросов.
- Подтверждён обновлённый `HEAD` (`af6cd293ea2e3ced8dcb3bdefcd7b148a785610b`) и чистый `git status` (только `docs/briefs/008_table_improve.md` и `docs/tasks/008_table_improve.md`).
- Запрос согласования у пользователя по 4 вопросам (часовой пояс в `meta.json` и UI, маска языка, семантика обрезки текста, сортировка одиночная/множественная и порядок для «Язык»). После получения ответов — возврат `planner` для создания и валидации `008-table-improve`.

### Проход 3 — 2026-12-18
- Получены ответы пользователя: `1A, 2A, 3B, 4A` (возражений по дефолтам из Прохода 1 `planner` нет).
- Обновлён `## Общий контекст` с зафиксированными решениями.
- Передача: повторный запуск/продолжение `planner` (субагент `01a28a37-285e-7de3-8f4c-947820411645` / `Aquinas`) для создания и валидации change `008-table-improve` (`openspec validate 008-table-improve --strict`, `openspec status --change 008-table-improve --json`) и подготовки handoff для `backend` (write scope, порядок реализации, критерии приёмки). Write scope `planner` прежний: `openspec/changes/008-table-improve/**` и секция `## Planner` в `docs/briefs/008_table_improve.md`.

### Проход 4 — 2026-12-18
- Получен финальный отчёт `planner` (Проход 2, субагент `01a28a37-285e-7de3-8f4c-947820411645` / `Aquinas`; субагент закрыт после завершения):
  - Из отчёта `planner`: `openspec validate 008-table-improve --strict` — exit 0 (`0 error, 0 warning`), `openspec status --change 008-table-improve --json` — exit 0 (`isPlanningComplete: true`, `isComplete: true`).
  - Собственная проверка `router`: `git status --porcelain=v1 -uall` (exit 0) подтверждает изменения строго в write scope `planner` (`openspec/changes/008-table-improve/**` и `docs/briefs/008_table_improve.md`); `openspec status --change 008-table-improve --json` (exit 0) подтверждает `isPlanningComplete: true`.
- Назначенный write scope для `backend` (согласно handoff `planner` — backend + frontend + документация + трекинг):
  - Backend: `services/backend/src/core/schemas/api/projects.py`, `services/backend/src/core/schemas/api/__init__.py`, `services/backend/src/core/services/projects_service.py`, `services/backend/src/core/services/project_access_service.py`, `services/backend/src/api/projects.py`, `services/backend/tests/**` (точечные тесты `test_projects.py`, `test_project_accesses.py`, `test_project_access_service.py`, при необходимости `test_projects_service.py` и правка наивных дат в фикстурах).
  - Frontend: `services/frontend/src/lib/{date,text}.ts` и `*.test.ts`, `services/frontend/src/types/api/projects.ts`, `services/frontend/src/types/ui/{filters,primitives}.ts`, `services/frontend/src/ui/filters/{EnumFilterPopover,TextFilterPopover}.tsx`, `services/frontend/src/ui/SortIndicator.tsx`, `services/frontend/src/features/projects/services/projects.{ts,test.ts}`, `services/frontend/src/features/projects/hooks/{useProjectsList,projectsHooks.test}.ts`, `services/frontend/src/features/projects/ui/{ProjectsTable,ProjectsScreen,ProjectsScreen.test,ProjectDetailDrawer,ProjectAccessesDrawer,ProjectAccessesDrawer.test}.tsx`, `services/frontend/e2e/smoke.spec.ts`.
  - Документация и трекинг: `docs/instructions/backend.md`, `docs/instructions/frontend.md`, `docs/CHANGELOG.md` (только под верхнее «Не выпущено»), чекбоксы `- [x]` в `openspec/changes/008-table-improve/tasks.md`, секция `## Backend` в `docs/briefs/008_table_improve.md`.
- Автономная передача: делегирование `backend` через `multi_agent_v1__spawn_agent`.

### Проход 5 — 2026-12-18
- Получен отчёт `backend` (Проход 1, субагент `01a28a4e-748d-76c1-a6c2-e5432d6aab2d` / `Epicurus`; субагент закрыт после завершения):
  - Из отчёта `backend`: все пункты `openspec/changes/008-table-improve/tasks.md` выполнены и отмечены `- [x]`; `make format`/`make lint`/`make test` (195 passed, coverage 99.65%)/`basedpyright` — exit 0; frontend `lint`/`typecheck`/`test` (22 файла, 115 тестов)/`build` — exit 0; пересобраны и подняты `teachloom-backend-service` (`8400->8000`, healthy) и `teachloom-frontend-service` (`3400->3400`); `openspec validate 008-table-improve --strict` — exit 0. Playwright E2E не запускался.
  - Собственная проверка `router`: `git status --porcelain=v1 -uall` (exit 0) подтверждает изменения строго в назначенном write scope; `sha256sum` защищённых файлов (`Makefile`, `services/backend/Makefile`, `AGENTS.md`, `docs/tasks/008_table_improve.md`) совпадают с baseline.
  - Проверка наличия секции `## Quality_gate` в брифе: присутствует.
- Назначенный write scope для `quality_gate`:
  - **Только чтение** кода, тестов, diff, документации и change;
  - запись **только** в секцию `## Quality_gate` (`### Проход 1 — 2026-12-18`) файла `docs/briefs/008_table_improve.md` (узким patch, без правки чужих секций).
- Автономная передача: делегирование `quality_gate` через `multi_agent_v1__spawn_agent`.

### Проход 6 — 2026-12-18
- Получен вердикт `quality_gate` (Проход 1, субагент `01a28a59-1741-78a0-8cbe-f0e6f195d396` / `Locke`; субагент закрыт): **PASS** (блокирующих дефектов нет).
  - Из отчёта `quality_gate`: независимо подтверждены форматирование/линт/типизация/тесты backend (`195 passed`, coverage `99.65%`, `basedpyright` 0 errors), OpenAPI и runtime (`DEBUG=true`, без `PUT`/`PATCH` и `422`, строковый `detail`), frontend (`lint`/`typecheck`/`test` `22` файла / `115` тестов/`build` + проверка DST под `TZ=America/New_York`), свежесть и доступность контейнеров (`teachloom-backend-service` `:8400` healthy, `teachloom-frontend-service` `:3400` `200`), `openspec validate 008-table-improve --strict`, чекбоксы `tasks.md` и `docs/CHANGELOG.md` под «Не выпущено».
  - Собственная проверка `router`: `git status --porcelain=v1 -uall` (exit 0), `git diff --shortstat` (`28 files changed, 1369 insertions(+), 140 deletions(-)`) и `sha256sum` защищённых файлов (`Makefile`, `services/backend/Makefile`, `AGENTS.md`, `docs/tasks/008_table_improve.md`) совпадают с состоянием до передачи `quality_gate` — посторонних правок нет; секция `## Quality_gate` (`Проход 1`, `PASS`) заполнена.
- Пайплайн `router → planner → backend → quality_gate → PASS` завершён. Архивирование change, финальная sync main specs, bump версии, коммит, тег, push, релиз и закрытие **не выполнялись** (ожидается отдельная прямая команда пользователя).

### Проход 7 — 2026-12-18 (синхронизация и архивирование)
- **Основание:** прямая команда пользователя («Синхронизируй, архивируй, повышай версию до 0.1.1, коммить, пуш в майн, релизь») после `PASS` `quality_gate` (Проход 1).
- **Синхронизация main specs (`openspec/changes/008-table-improve/specs/` → `openspec/specs/`):**
  - Создана новая спецификация `openspec/specs/frontend-formatting/spec.md` (с `## Purpose` из дельты и 2 требованиями).
  - Обновлены `project-access-backend/spec.md` (1 MODIFIED), `project-access-frontend/spec.md` (1 MODIFIED), `projects-read/spec.md` (3 MODIFIED, 3 ADDED), `projects-ui/spec.md` (3 MODIFIED, 2 ADDED).
  - Проверено отсутствие дельта-заголовков в `openspec/specs/`.
  - `openspec validate --specs --strict` — exit `0` (`17 passed, 0 failed`).
- **Архивирование:**
  - `openspec/changes/008-table-improve` перемещён в `openspec/changes/archive/2026-12-18-008-table-improve` (включая `.openspec.yaml` и `tasks.md` `14/14`).
  - `openspec list --json` — exit `0` (`"changes": []`).

### Проход 8 — 2026-12-18 (выпуск `0.1.1`)
- **Основание:** прямая команда пользователя («Синхронизируй, архивируй, повышай версию до 0.1.1, коммить, пуш в майн, релизь») после `PASS` `quality_gate` (Проход 1).
- **Коммиты перед релизом:**
  - `008-table-improve`: `376ea2a897195192c6cd29023417e140502e7a66` (`Improve projects table, filtering, and date formatting (008-table-improve)`).
  - `007-deploy`: `af6cd293ea2e3ced8dcb3bdefcd7b148a785610b` (`Sync and archive 007-deploy`).
- **Сверка и повышение версий (`0.1.0` → `0.1.1`):**
  - `services/backend/pyproject.toml` → `0.1.1`.
  - `services/backend/uv.lock` (`teachloom-backend`) → `0.1.1`.
  - `services/frontend/package.json` → `0.1.1`.
  - `services/frontend/package-lock.json` (корень и `packages[""]`) → `0.1.1`.
  - `services/backend/src/main.py` не передаёт `version` в `Application(...)` (оставлено без изменений); фиктивный корневой package-файл не создавался, теги `:latest` не изменялись.
- **Changelog:** в `docs/CHANGELOG.md` сверху оставлена пустая секция `## Не выпущено`, готовые записи (`008_table_improve` и `007-deploy`) перенесены в `## 0.1.1 — 2026-12-18`.
- **Проверки после bump:**
  - Backend (выполнено на предыдущем шаге до прерывания сессии): `uv sync --directory services/backend --locked --dry-run` (exit `0`, `Would make no changes`), `make lint` (exit `0`, `mypy`: 0 issues in 77 source files, `flake8`: 0), `make test` (exit `0`, `195 passed`, coverage `src` `99.65%`).
  - Frontend (собственная проверка): `npm --prefix services/frontend run lint && npm --prefix services/frontend run typecheck && npm --prefix services/frontend test` — exit `0` (`eslint` и `tsc --noEmit` чисто; Vitest: `22 passed (22)`, `115 passed (115)`).
- **Тег, push и релиз:** на release commit `Release 0.1.1` ставится аннотированный тег `0.1.1`; выполняются `git push origin main`, `git push origin 0.1.1`, fast-forward ветки `release` до `main` и `git push origin release` (для запуска `.github/workflows/deploy-release.yml`).

## Planner
### Проход 1 — 2026-12-18 (сбор фактов и открытые вопросы)
- Статус: **остановлено на согласование открытых вопросов** (change `openspec/changes/008-table-improve` не создавался до получения ответов пользователя).

#### Фактический baseline (собственная проверка)
- Расхождение с `## Общий контекст` (зафиксировано без правки чужих секций):
  - Фактический `HEAD`: `af6cd29` (`Sync and archive 007-deploy`), ветка `main`.
  - `git status --porcelain=v1 -uall` (exit 0): только `?? docs/briefs/008_table_improve.md` и `?? docs/tasks/008_table_improve.md` (dirty diff по `007-deploy` уже закоммичен/синхронизирован).
  - `openspec list --json` (exit 0): `"changes": []`, `root.path = "/srv/TeachLoom"` (`007-deploy` архивирован в `openspec/changes/archive/2026-12-18-007-deploy/`).
- `sha256sum` защищённых файлов (exit 0) совпадают с указанными в брифе:
  - `Makefile`: `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`
  - `services/backend/Makefile`: `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`
  - `AGENTS.md`: `c241cb89066dece5f538bcf0c71811001dea1ef281e95755175d062f329d7630`
  - `docs/tasks/008_table_improve.md`: `4dd6040874cf246f3766ed1c5e66d9b5cea3a35f392b4d03888993de1fdaf6f0`

#### Прочитанные спецификации и код репозитория
- Инструкции и контракты: `AGENTS.md`, `.agents/skills/project-pipeline/SKILL.md`, `agents/planner.md`, `.agents/skills/frontend/SKILL.md`, `docs/instructions/frontend.md`, `.agents/skills/openspec-propose/SKILL.md`, `openspec/config.yaml`, `docs/tasks/008_table_improve.md`.
- Спецификации OpenSpec: `openspec/specs/projects-read/spec.md`, `projects-ui/spec.md`, `projects-cicd/spec.md`, `table-view-layout/spec.md`, `backend-http-foundation/spec.md`, `frontend-shell/spec.md`, `project-access-frontend/spec.md`.
- Backend (`services/backend`):
  - `src/main.py` (обработчики ошибок 400/401/404/500 со строковым `detail`, удаление `422` из OpenAPI; `RequestValidationError` → 400 `Проверьте параметры запроса`).
  - `src/api/projects.py` (`GET /projects` → `list[ProjectCard]`, `GET /projects/{project_name}` → `ProjectDetail`, без query-параметров).
  - `src/api/responses.py`, `src/api/project_accesses.py`.
  - `src/core/schemas/baseschema.py`, `src/core/schemas/api/projects.py` (`ProjectCard`, `ProjectDetail`, `ProjectChange` — все поля с русскими `description`, `extra="allow"`, `created_at`/`updated_at`/`dt` сейчас `str` без преобразования), `src/core/schemas/api/project_accesses.py` (`created_at: datetime`, `expires_at: datetime | None` в UTC).
  - `src/core/protocols/utils/project_reader_protocol.py`, `src/core/services/projects_service.py` (читает через `ProjectsReaderProtocol`, сортирует по `sorted(self.reader.names())`, перезаписывает `project_name` и `presentation_url`, вырезает `sources` и `changes` в списке).
  - `src/utils/projects.py` (`FileProjectsReader`, `utf-8-sig`, `O_NOFOLLOW`), `src/utils/basemodel.py`, `src/models/project_accesses.py` (`DateTime(timezone=True)`).
  - `src/depends/services.py`, `src/depends/utils.py`, `src/settings.py`, `src/core/exceptions/base.py`, `pyproject.toml` (Python 3.15.3, `tzdata` установлен, `cov-fail-under=90`), `tests/api/test_projects.py` (сейчас использует строки `"01.01"`, `"02.01"` в `BASE_CARD`), `tests/unit/test_model_descriptions.py`.
- Frontend (`services/frontend`):
  - `package.json` (`antd ^6.7.4`, `@ant-design/icons ^6.3.4`, `next 16.5.3`, `react 19.3.1`, `zod ^4.6.7`, `typescript ^6.0.3`, `vitest ^5.1.2`, `@playwright/test ^1.66.0`).
  - `src/app/AppProviders.tsx` (уже подключена локаль `antd/locale/ru_RU`), `src/app/MainScreenLayout.tsx`, `src/app/globals.css`.
  - `src/features/projects/ui/ProjectsScreen.tsx` (в `toolbar` уже есть пустой слот `data-testid="projects-toolbar-actions"` справа от заголовка «Проекты»; при `error` сейчас таблица целиком заменяется на `Alert`).
  - `src/features/projects/ui/ProjectsTable.tsx` (3 колонки: «Наименование», «Описание», «Действия»; без сортировки, фильтров и обрезки).
  - `src/features/projects/ui/ProjectDetailDrawer.tsx` (`created_at`, `updated_at`, `changes[].dt` выводятся сырыми строками; есть `KNOWN_PROJECT_KEYS`).
  - `src/features/projects/ui/ProjectAccessesDrawer.tsx` (единственное другое место с датами в `src/` — локальный `Intl.DateTimeFormat("ru-RU", ...)` без относительных «Сегодня/Вчера/Завтра»).
  - `src/features/projects/hooks/useProjectsList.ts`, `src/features/projects/services/projects.ts` (Zod-схемы `z.looseObject(...) satisfies z.ZodType<...>`), `src/features/projects/services/projectAccess.ts`.
  - `src/types/api/projects.ts`, `src/types/api/http.ts`, `src/types/ui/sort.ts`, `src/types/ui/filters.ts`, `src/types/ui/primitives.ts`.
  - `src/api/client.ts` (`apiFetch`), `src/lib/sort.ts`, `src/hooks/useSortCycle.ts`.
  - `src/ui/SortIndicator.tsx`, `src/ui/filters/TextFilterPopover.tsx`, `src/ui/filters/EnumFilterPopover.tsx`, `src/ui/filters/filterTrigger.ts` (примитивы уже готовы, включая `SortIndicator` с 3 состояниями, `TextFilterPopover`, `EnumFilterPopover` на `Checkbox.Group` с поддержкой строковых значений включая `""`), `src/ui/TableViewLayout.tsx`, `src/ui/table-view-layout.css`, `src/ui/IconButton.tsx`, `src/ui/index.ts`.
  - `e2e/smoke.spec.ts` (мокает `ProjectCard`).

#### Проверка `PresentationMaster` (read-only, `/srv/PresentationMaster`, `HEAD: ef8b7df`)
1. **Часовой пояс и `meta.json`**:
   - В `/srv/PresentationMaster/.agents/skills/lesson/SKILL.md` (строка 49) указано:
     > «Используй фактическое время UTC ISO 8601 с Z. При создании все три отметки совпадают. За каждое обращение с изменениями добавь одну запись в changes и обнови updated_at тем же временем. ... Даты в интерфейсе показывай в часовом поясе системы.»
   - Отдельного поля `timezone` (или `tz`) в `meta.json` **нет** ни в `lesson/SKILL.md`, ни в `Task.md`, ни в `update-catalog.ps1`, ни в одном из 5 реальных `meta.json`.
   - Во всех 5 проектах в `/srv/PresentationMaster/output/*/meta.json` проверены `created_at`, `updated_at` и все `changes[].dt` — **везде присутствует суффикс `Z` (UTC ISO 8601, `non_z = []`)**:
     - `cn_2026-12-16_new_year_kitchen` (`2026-12-16T18:11:58Z`, `2026-12-17T06:36:55.191Z`, 2 записи `changes`)
     - `cn_2026-12-16_pink_party` (`2026-12-16T17:25:00Z`, `2026-12-16T17:56:35Z`, 14 записей `changes`, с UTF-8 BOM)
     - `eng_2026-12-17_beauty_advent` (`2026-12-17T05:34:43Z`, `2026-12-17T05:34:43Z`, 1 запись `changes`)
     - `eng_2026-12-17_glow_studio` (`2026-12-17T05:10:31Z`, `2026-12-17T05:31:32Z`, 4 записи `changes`)
     - `eng_2026-12-17_new_year_kitchen` (`2026-12-17T05:28:01Z`, `2026-12-17T05:28:01Z`, 1 запись `changes`)
   - В `quiz/SKILL.md` и `sync/SKILL.md` упоминаний часового пояса нет. `CLAUDE.md` и `GEMINI.md` ссылаются на `AGENTS.md`.
   - Репозиторий `PresentationMaster` не изменялся.
2. **Именование папок и маска языка**:
   - `lesson/SKILL.md` (строка 28): `output/{eng|cn}_YYYY-MM-DD_word_one/`.
   - `Task.md` (строки 14–15): `{l}_{d}-{n}`, где `l` всегда `eng` или `cn`.
   - `update-catalog.ps1` (строка 5): `if ($dir.Name -cnotmatch '^(eng|cn)_') { continue }` (учитывает регистр).
   - Фактические папки: `cn_*` (2 шт.) и `eng_*` (3 шт.). Префикс `en_` отсутствует.

#### Открытые вопросы для согласования с пользователем
1. **Часовой пояс в `meta.json` и отображение дат в UI** *(критично для совместимости с 5 текущими проектами)*:
   - В `PresentationMaster` отдельного поля `timezone` нет, но все даты (`created_at`, `updated_at`, `changes[].dt`) уже хранятся в UTC ISO 8601 с `Z`, что прямо закреплено в `lesson/SKILL.md`.
   - **Вариант A (рекомендуется):** требовать наличие часового пояса (`Z` или смещения `±HH:MM`) внутри самих строк дат `created_at`, `updated_at`, `changes[].dt` (backend парсит ISO 8601 aware-datetime и всегда нормализует/отдаёт в UTC с `Z`; правка `PresentationMaster` не требуется, т.к. `lesson/SKILL.md` и все 5 `meta.json` уже соответствуют). В UI даты отображаются в **локальном часовом поясе браузера** (как уже работает `ProjectAccessesDrawer` и как указано в `lesson/SKILL.md`). Уточнить подвопрос для невалидных/наивных дат без `Z`/`±HH:MM`: отклонять проект как повреждённый (как требует `projects-read` для неверной структуры — пропуск в списке, 500 в карточке) или считать их UTC?
   - **Вариант B:** добавить отдельное обязательное поле `timezone` (например, IANA `Europe/Moscow`) в корень `meta.json` и отображать даты в UI в поясе проекта (или браузера). В этом случае потребуется отдельная задача/правка в репозитории `igor-526/PresentationMaster` (обновить `lesson/SKILL.md` и 5 существующих `meta.json`), иначе без fallback все 5 проектов перестанут читаться.
2. **Маска определения языка из имени папки (`project_name`)**:
   - В `PresentationMaster` используется префикс `eng_` (не `en_`) и `cn_`.
   - **Вариант A (рекомендуется):** префикс `eng_` → `"EN"`, `cn_` → `"CN"` (регистронезависимо, т.е. `^eng_` / `^cn_`), всё остальное → `""` («Не определено»).
   - **Вариант B:** строго с учётом регистра `^(eng|cn)_` (как в `update-catalog.ps1`).
   - **Вариант C:** принимать `eng_` и `en_` → `"EN"`, `cn_` → `"CN"` (регистронезависимо).
3. **Точная семантика обрезки текста** («Если текст превышает допустимый объём, то последний символ заменяем "..."»):
   - Например, для лимита `max = 50` и строки длины `51`:
   - **Вариант A (буквально, рекомендуется):** `text.slice(0, max - 1) + "..."` — 49 символов исходного текста + `...` (итоговая длина 52).
   - **Вариант B (итоговая длина `<= max`):** `text.slice(0, max - 3) + "..."` — 47 символов исходного текста + `...` (итоговая длина 50).
4. **Сортировка: одиночная vs множественная и порядок по колонке «Язык»**:
   - **Вариант A (рекомендуется):** одиночная сортировка (`sort_by=language|name|description`, `sort_dir=asc|desc`), что соответствует существующему примитиву `SortIndicator` (3 состояния, без номера приоритета). По колонке «Язык» сортировать по русскому названию (`Английский`, `Китайский`, `Не определено`) — тогда пустые («Не определено») при ASC идут в конце.
   - **Вариант B:** одиночная сортировка, но по колонке «Язык» сортировать по коду в таблице (`""`, `"CN"`, `"EN"`).
   - **Вариант C:** множественная сортировка по нескольким колонкам одновременно (с указанием способа сортировки языка: по русскому названию или по коду).

#### Принимаемые по умолчанию решения (если пользователь не возразит)
- **Определение языка и DTO:** поле `language` (`StrEnum` / `Literal["", "EN", "CN"]`) вычисляется на backend в `ProjectsService` из `project_name` (перезаписывает одноимённое поле из `meta.json`, как `project_name` и `presentation_url`) и возвращается в `ProjectCard` и `ProjectDetail`. В `ProjectDetailDrawer` добавляется строка «Язык», а `language` добавляется в `KNOWN_PROJECT_KEYS`.
- **Query-параметры `GET /projects`:** `language` (повторяемый параметр, логика ИЛИ, принимает `""`, `"EN"`, `"CN"`), `name` (строка, регистронезависимая регулярка `re.IGNORECASE`), `description` (строка, регистронезависимая регулярка `re.IGNORECASE`), `sort_by` / `sort_dir` (если выбрана одиночная сортировка). Невалидное регулярное выражение или длина паттерна > 200 символов → `ClientError` → HTTP `400` со строковым `detail` (без `422`). Пустые/пробельные `name` и `description` не фильтруют.
- **Сортировка по умолчанию и кнопка «Сбросить»:** без параметров сортировки сохраняется текущий порядок `project_name ASC`. Кнопка «Сбросить» (в правом слоте `toolbar` рядом с «Проекты», `danger`, `variant="outlined"`, иконка фильтра, текст «Сбросить», tooltip «Сбросить все фильтры») `disabled`, когда не задан ни один фильтр (`language`, `name`, `description`) и не выбрана пользовательская сортировка (`sort_by` не задан). При нажатии сбрасывает фильтры и сортировки мгновенно (без ожидания debounce).
- **Debounce и ошибки регулярки на UI:** для текстовых фильтров debounce `300 мс` (≥250 мс по `frontend/SKILL.md`), для `language` и сортировки — сразу, с отменой предыдущего запроса через `AbortController`. При HTTP `400` от невалидного фильтра таблица (шапка с фильтрами) не размонтируется, чтобы пользователь мог исправить ввод или нажать «Сбросить».
- **Общие хелперы в `services/frontend/src/lib/`:**
  - `src/lib/date.ts` — форматирование даты (`Сегодня в HH:MM`, `Вчера в HH:MM`, `Завтра в HH:MM`, `dd.mm.yyyy HH:MM`), применяется в `ProjectDetailDrawer` (`created_at`, `updated_at`, `changes[].dt`) и `ProjectAccessesDrawer` (`created_at`, `expires_at`, если не `null`).
  - `src/lib/text.ts` — обрезка текста (возвращает `{ text, truncated }` или аналогично), `Tooltip` с полным текстом показывается только если `truncated === true` (для «Наименования» `max=50`, для «Описания» `max=90`).
- **Архитектура backend:** новые сущности БД, репозитории и миграции не требуются (проекты читаются из ФС через `ProjectsReaderProtocol`). Бизнес-логика фильтрации, сортировки, вычисления `language` и нормализации дат — исключительно в `ProjectsService`. Все Pydantic-поля с `Field(default=..., description="...")` на русском; без `PUT`/`PATCH`; без `422` в OpenAPI.
- **Внешние зависимости и репозитории:** `PresentationMaster` не правится в рамках этой задачи; обновление его скиллов (при выборе варианта B в вопросе 1) — отдельная задача в репозитории `igor-526/PresentationMaster`.

### Проход 2 — 2026-12-18 (создание и валидация change `008-table-improve`)
- Статус: **готово к передаче в `backend`** (`openspec validate 008-table-improve --strict` → exit 0, `isPlanningComplete: true`).

#### Принятые решения
- **1A (даты и часовой пояс):** `created_at`, `updated_at`, `changes[].dt` в `meta.json` обязаны быть строками ISO 8601 с явным `Z` или `±HH:MM`; наивные даты, даты без времени, числовые строки (`"01.01"`, `"1700000000"`) и числа отклоняются как повреждённые (пропуск в `GET /projects`, HTTP `500` в `GET /projects/{project_name}`). Backend конвертирует их в UTC (`Z`), поля схем `ProjectCard`/`ProjectChange` переводятся на `datetime` (единообразно с `ProjectAccessResponse`). В `ProjectAccessService._to_response` применяется явное `.astimezone(UTC)` для `created_at` и непустого `expires_at`. Правка `PresentationMaster` не требуется. UI показывает даты в локальном часовом поясе браузера (`Сегодня в HH:MM`, `Вчера в HH:MM`, `Завтра в HH:MM`, `dd.mm.yyyy HH:MM`).
- **2A (маска языка):** `^eng_` → `"EN"`, `^cn_` → `"CN"` (`re.IGNORECASE`), остальное → `""` («Не определено»). Вычисляется в `ProjectsService._read`, перезаписывает одноимённое поле из `meta.json`.
- **3B (обрезка текста):** итоговая длина `<= max` (`text.slice(0, max - 3) + "..."` при `max > 3`; `".".repeat(max)` при `max` из `1..3`; `""` при `max <= 0`). «Наименование» — `50`, «Описание» — `90`; `Tooltip` только при `truncated === true`.
- **4A (сортировка):** одиночная (`sort_by=language|name|description`, `sort_dir=asc|desc`, по умолчанию `asc` при указанном `sort_by`; `sort_dir` без `sort_by` → HTTP `400`). «Язык» сортируется по русскому названию (`Английский` < `Китайский` < `Не определено`), «Наименование» и «Описание» — через `.casefold()`. Tie-breaker — `project_name ASC` (обеспечивается стабильностью Timsort поверх `sorted(self.reader.names())`). Без `sort_by` сохраняется `project_name ASC`.
- Дефолты из Прохода 1 приняты без изменений (повторяемый `language` с ИЛИ, regex `<= 200` символов с `re.IGNORECASE`, невалидные параметры/regex → `400` до чтения ФС, пустые/пробельные `name`/`description` не фильтруют, debounce `300 мс`, мгновенный сброс без debounce, сохранение `ProjectsTable` смонтированной при ошибке).

#### Проверка контекста (собственная vs предыдущий запуск)
- **Из сообщения предыдущего запуска `planner`:** создана директория `openspec/changes/008-table-improve/.openspec.yaml`, записаны `proposal.md` и 4 spec-файла (`frontend-formatting`, `projects-read`, `project-access-backend`, `projects-ui`); в рантайме (`Pydantic 2.14.4`, `FastAPI 0.168.2`) проверено, что `AwareDatetime` принимает `"01.01"`/timestamp, `datetime` с `+03:00` сохраняет смещение без `.astimezone(UTC)`, а `list[StrEnum]` корректно разбирает `?language=&language=EN` и отклоняет `RU`/`en` в `RequestValidationError`.
- **Собственная проверка в этом проходе:** перечитаны бриф, задача, правила, `Makefile`, `services/backend/Makefile`, `services/frontend/package.json`, `pyproject.toml`, фактический код backend/frontend (`projects.py`, `projects_service.py`, `project_access_service.py`, `depends/services.py`, `main.py`, `ProjectsScreen.tsx`, `ProjectsTable.tsx`, `ProjectDetailDrawer.tsx`, `ProjectAccessesDrawer.tsx`, `useProjectsList.ts`, `services/projects.ts`, UI-примитивы и `e2e/smoke.spec.ts`), а также все уже созданные spec-файлы.
  - Выявлено и учтено: в `ProjectsScreen.tsx` у `projects-toolbar-actions` стоит `aria-hidden="true"` (нужно снять); в `e2e/smoke.spec.ts` `MOCK_PROJECTS` не содержит `language` и проверяет 3 колонки (включено в write scope); в `projects-ui/spec.md` при первичной валидации `--strict` (exit 1) обнаружены 2 переименованных сценария baseline и 3 warning по длине текста требований (`> 500` символов) — исправлено; в `projects-read/spec.md` двойной `WHEN`/`THEN` разбит на 2 отдельных сценария.

#### Созданные/обновлённые артефакты OpenSpec
- `openspec/changes/008-table-improve/.openspec.yaml`
- `openspec/changes/008-table-improve/proposal.md`
- `openspec/changes/008-table-improve/design.md`
- `openspec/changes/008-table-improve/tasks.md`
- `openspec/changes/008-table-improve/specs/frontend-formatting/spec.md` (новая capability)
- `openspec/changes/008-table-improve/specs/projects-read/spec.md` (delta)
- `openspec/changes/008-table-improve/specs/project-access-backend/spec.md` (delta)
- `openspec/changes/008-table-improve/specs/projects-ui/spec.md` (delta)
- `openspec/changes/008-table-improve/specs/project-access-frontend/spec.md` (delta)

#### Обоснование новых типов
- `ProjectLanguage`, `ProjectSortBy`, `SortDir` (`StrEnum` с русскими docstring в `core/schemas/api/projects.py`, реэкспорт в `core/schemas/api/__init__.py`): конечные перечислимые домены публичного API. Скаляра `str` недостаточно — `StrEnum` даёт единый источник истины для OpenAPI `enum`, автоматической валидации FastAPI (`RequestValidationError` → HTTP `400` без `422`), Pydantic и статической типизации без дублирования проверок.
- Новые сущности БД, репозитории, проекции и исключения не вводятся (используется существующий `ClientError`).
- На frontend `src/types/api/projects.ts` содержит только `export type`; константы `PROJECT_LANGUAGE_LABELS` и `PROJECT_LANGUAGE_OPTIONS` размещаются в `src/features/projects/services/projects.ts`.

#### Сервис-владелец и граф зависимостей маршрутов
- `GET /projects`, `GET /projects/{project_name}` → владелец `ProjectsService`; зависимости: `require_teacher_access` (`AuthService`), `get_projects_service` (`ProjectsReaderProtocol`, `project_access_settings.presentations_base_url`).
- `GET/POST /projects/{project_name}/accesses` → владелец `ProjectAccessService`; зависимости без изменений.

#### Команды проверки OpenSpec
- `openspec validate 008-table-improve --strict` (первый прогон) → exit `1` (2 ошибки из-за переименованных сценариев в `projects-ui/spec.md`, 3 warning `> 500` символов).
- `openspec validate 008-table-improve --strict` (после исправлений) → exit `0` (`Change '008-table-improve' is valid`, 0 ошибок, 0 предупреждений).
- `openspec status --change 008-table-improve --json` → exit `0` (`isPlanningComplete: true`, `isComplete: true`, `proposal`/`specs`/`design`/`tasks` — `done`).

#### Handoff для `backend`
- **Порядок реализации:** строго по группам `1 → 2 → 3 → 4` из `openspec/changes/008-table-improve/tasks.md` (сначала backend-схемы/сервисы/роуты/тесты/доки, затем frontend-утилиты/типы/сервис, затем UI-примитивы/хук/таблица/экран/Drawers/smoke/доки, в конце `docs/CHANGELOG.md` и пересборка контейнеров).
- **Точный write scope:**
  - Backend:
    - `services/backend/src/core/schemas/api/projects.py`
    - `services/backend/src/core/schemas/api/__init__.py`
    - `services/backend/src/core/services/projects_service.py`
    - `services/backend/src/core/services/project_access_service.py`
    - `services/backend/src/api/projects.py`
    - `services/backend/tests/api/test_projects.py`, `services/backend/tests/api/test_project_accesses.py`, `services/backend/tests/unit/test_project_access_service.py` (и при необходимости новый `services/backend/tests/unit/test_projects_service.py` / обновление фикстур `meta.json` с наивными датами в существующих тестах)
  - Frontend:
    - `services/frontend/src/lib/date.ts`, `services/frontend/src/lib/date.test.ts`
    - `services/frontend/src/lib/text.ts`, `services/frontend/src/lib/text.test.ts`
    - `services/frontend/src/types/api/projects.ts`
    - `services/frontend/src/types/ui/filters.ts`, `services/frontend/src/types/ui/primitives.ts`
    - `services/frontend/src/ui/filters/EnumFilterPopover.tsx`, `services/frontend/src/ui/filters/TextFilterPopover.tsx`, `services/frontend/src/ui/SortIndicator.tsx`
    - `services/frontend/src/features/projects/services/projects.ts`, `services/frontend/src/features/projects/services/projects.test.ts`
    - `services/frontend/src/features/projects/hooks/useProjectsList.ts`, `services/frontend/src/features/projects/hooks/projectsHooks.test.ts`
    - `services/frontend/src/features/projects/ui/ProjectsTable.tsx`, `services/frontend/src/features/projects/ui/ProjectsScreen.tsx`, `services/frontend/src/features/projects/ui/ProjectsScreen.test.tsx`
    - `services/frontend/src/features/projects/ui/ProjectDetailDrawer.tsx`, `services/frontend/src/features/projects/ui/ProjectAccessesDrawer.tsx`, `services/frontend/src/features/projects/ui/ProjectAccessesDrawer.test.tsx`
    - `services/frontend/e2e/smoke.spec.ts`
  - Документация и бриф:
    - `docs/instructions/backend.md`, `docs/instructions/frontend.md`, `docs/CHANGELOG.md` (только под верхнее «Не выпущено»)
    - `openspec/changes/008-table-improve/tasks.md` (отметка выполненных чекбоксов `- [x]`)
    - секция `## Backend` в `docs/briefs/008_table_improve.md`
  - **Не трогать:** `Makefile`, `services/backend/Makefile`, `.docker-compose/docker-compose.backend.yml`, `AGENTS.md`, `openspec/specs/**`, `docs/tasks/008_table_improve.md`, `PresentationMaster`, чужие секции брифа. Не делать archive, bump, commit, tag, push.
- **Критерии приёмки и обязательные проверки:**
  - Backend: `make format`, `make lint`, `make test` (coverage `>= 90%` по `src`), `uv run --directory services/backend basedpyright` — все exit 0; все Pydantic-поля с русскими `Field(default=..., description="...")`; без `PUT`/`PATCH`; без `422` в OpenAPI; строковый `detail` в `400`/`401`/`404`/`500`.
  - Frontend: `npm --prefix services/frontend run lint`, `typecheck`, `test`, `build` — все exit 0.
  - Контейнеры: обязательная пересборка `make fe-build && make fe` и проверка `docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400` (плюс при необходимости `make be-build && make be`).
- **Риски:** breaking-отклонение локальных/тестовых `meta.json` с наивными датами; изменение OpenAPI-типа дат проектов на `format: date-time`; сохранение `ProjectsTable` смонтированной во flex-колонке при `error !== null` (не сломать sticky header и скролл body); `e2e/smoke.spec.ts` требует обновления `MOCK_PROJECTS` и 4 колонок.

## Backend

### Проход 1 — 2026-12-18

#### План и ход выполнения
Реализованы все задачи `openspec/changes/008-table-improve/tasks.md` строго по группам `1 → 2 → 3 → 4` в соответствии с `design.md`, spec deltas и согласованными решениями `1A, 2A, 3B, 4A`. Все чекбоксы в `tasks.md` отмечены `- [x]`.

#### Изменённые файлы (строго в выданном write scope)
- **Backend:**
  - `services/backend/src/core/schemas/api/projects.py` — добавлены `ProjectLanguage`, `ProjectSortBy`, `SortDir` (`StrEnum` с русскими docstring), поле `language` в `ProjectCard`, перевод `created_at`, `updated_at` и `ProjectChange.dt` на `datetime` с русскими `Field(default=..., description="...")` (UTC).
  - `services/backend/src/core/schemas/api/__init__.py` — реэкспорт `ProjectLanguage`, `ProjectSortBy`, `SortDir`.
  - `services/backend/src/core/services/projects_service.py` — добавлены `_parse_utc_datetime` (строгая проверка `str` → `fromisoformat` → `tzinfo`/`utcoffset` → `.astimezone(UTC)`), `_detect_language` (`^eng_` → `EN`, `^cn_` → `CN` CI, иначе `""`, перезапись из `meta.json`), нормализация дат в `_read`, валидация query-параметров до `self.reader.names()` (`sort_dir` без `sort_by`, regex `> 200`, `re.error` → `ClientError`), фильтрация (`language` ИЛИ, `name`/`description` regex CI, пропуск пробельных) и стабильная одиночная сортировка (русские названия для `language`, `casefold()` для `name`/`description`, tie-breaker `project_name ASC`).
  - `services/backend/src/api/projects.py` — добавлены query-параметры `language`, `name`, `description`, `sort_by`, `sort_dir` через `Annotated[..., Query(description="...")]`, проброс в `ProjectsService.list_projects`, без `422` в OpenAPI.
  - `services/backend/src/core/services/project_access_service.py` — явное приведение `created_at` и непустого `expires_at` к UTC через `.astimezone(UTC)` в `_to_response`.
  - `services/backend/tests/api/test_projects.py` — обновлены фикстуры на ISO UTC и добавлено `language`, добавлены тесты на нормализацию дат, отклонение наивных/числовых дат, определение/перезапись языка, фильтрацию и сортировку, HTTP `400` без чтения ФС и OpenAPI-контракт.
  - `services/backend/tests/unit/test_project_access_service.py`, `services/backend/tests/api/test_project_accesses.py` — тесты нормализации смещения `+03:00` в UTC (`Z`) и сохранения `null` для `expires_at`.
- **Frontend:**
  - `services/frontend/src/lib/date.ts`, `date.test.ts` — новый хелпер `formatDateTime(value, now?)` (`Сегодня/Вчера/Завтра в HH:MM`, `dd.mm.yyyy HH:MM`, сравнение календарных дней в локальной зоне через UTC-полночь локальных дат).
  - `services/frontend/src/lib/text.ts`, `text.test.ts` — новый хелпер `truncateText(text, max)` (`<= max`, `...` при `max > 3`, `1..3` точек при `max <= 3`, `""` при `max <= 0`, признак `truncated`).
  - `services/frontend/src/types/api/projects.ts` — только `export type`: `ProjectLanguage`, `ProjectSortBy`, `SortDir`, `ProjectsQueryDto`, поле `language` в `ProjectCardDto`.
  - `services/frontend/src/features/projects/services/projects.ts`, `projects.test.ts` — `ProjectLanguageSchema`, `language` в `ProjectCardSchema`, `PROJECT_LANGUAGE_LABELS`, `PROJECT_LANGUAGE_OPTIONS`, `buildProjectsQueryString`, передача query в `fetchProjects`.
  - `services/frontend/src/types/ui/filters.ts`, `services/frontend/src/types/ui/primitives.ts`, `services/frontend/src/ui/SortIndicator.tsx`, `services/frontend/src/ui/filters/EnumFilterPopover.tsx`, `services/frontend/src/ui/filters/TextFilterPopover.tsx` — опциональные `ariaLabel` (и `inputAriaLabel`, `allowClear` в `TextFilterPopover`) с сохранением значений по умолчанию.
  - `services/frontend/src/features/projects/hooks/useProjectsList.ts`, `projectsHooks.test.ts` — приём `ProjectsQueryDto` с зависимостью от `buildProjectsQueryString` и отменой через `AbortController`, хук `useProjectsFilters` (debounce `300 мс`, мгновенный сброс с отменой таймера).
  - `services/frontend/src/features/projects/ui/ProjectsTable.tsx` — 4 колонки («Язык» с `Tooltip` и ненулевой областью наведения для `""`, «Наименование» с обрезкой до 50, «Описание» с обрезкой до 90, «Действия»), `SortIndicator` и popover-фильтры в шапках первых трёх колонок.
  - `services/frontend/src/features/projects/ui/ProjectsScreen.tsx`, `ProjectsScreen.test.tsx` — кнопка «Сбросить» (`danger`, `variant="outlined"`, `FilterOutlined`, `Tooltip` «Сбросить все фильтры», `disabled` без активных фильтров/сортировки), снят `aria-hidden="true"` с `projects-toolbar-actions`, `Alert` ошибки выводится над смонтированной `ProjectsTable` во flex-колонке (`height: 100%; min-height: 0`).
  - `services/frontend/src/features/projects/ui/ProjectDetailDrawer.tsx` — строка «Язык», `language` в `KNOWN_PROJECT_KEYS`, форматирование `created_at`, `updated_at`, `changes[].dt` через `formatDateTime`.
  - `services/frontend/src/features/projects/ui/ProjectAccessesDrawer.tsx`, `ProjectAccessesDrawer.test.tsx` — удалён локальный форматтер дат, подключён `formatDateTime` из `@/lib/date`.
  - `services/frontend/e2e/smoke.spec.ts` — добавлено `language` в `ProjectCard`/`MOCK_PROJECTS`, обновлены ожидания на 4 колонки, проверку `disabled` кнопки «Сбросить», клик по описанию `nth(2)` и поля Drawer.
- **Документация и трекинг:**
  - `docs/instructions/backend.md` — обновлён контракт `GET /projects`, `GET /projects/{project_name}` (язык, строгие даты UTC с `Z`, query-параметры, `400`/`500`) и доступов.
  - `docs/instructions/frontend.md` — задокументированы `src/lib/date.ts`, `src/lib/text.ts` и обновлённый экран «Проекты».
  - `docs/CHANGELOG.md` — добавлена запись под верхний раздел `## Не выпущено` (включая breaking-требование к часовому поясу в `meta.json`), без bump версии, коммита и тега.
  - `openspec/changes/008-table-improve/tasks.md` — отмечены все пункты `1.1–4.2`.

#### Выполненные проверки и exit code
- `uv run --directory services/backend ruff format tests/api/test_projects.py` → exit `0`
- `make format` → exit `0` (`ruff check` passed, `77 files left unchanged`)
- `make lint` → exit `0` (`mypy`: 0 issues in 77 files; `flake8`: 0 issues)
- `make test` → exit `0` (**195 passed**, coverage всего `src`: **99.65%**; `projects_service.py`, `api/projects.py`, `schemas/api/projects.py` — по 100%)
- `uv run --directory services/backend basedpyright` → exit `0` (`0 errors, 0 warnings, 0 notes`)
- `npm --prefix services/frontend run lint` → exit `0`
- `npm --prefix services/frontend run typecheck` → exit `0`
- `npm --prefix services/frontend test` → exit `0` (**22 test files passed, 115 tests passed**)
- `npm --prefix services/frontend run build` → exit `0` (Next.js 16.5.3 Turbopack standalone)
- `make be-build && make be` → exit `0` (`teachloom-backend-service` Up, healthy, `0.0.0.0:8400->8000/tcp`)
- `make fe-build && make fe` → exit `0` (`teachloom-frontend-service` Up, `0.0.0.0:3400->3400/tcp`)
- `docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400` → exit `0` (`0.0.0.0:3400`)
- `curl -fsS http://127.0.0.1:8400/health` → exit `0` (`{"status":"ok"}`)
- `curl -fsS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3400/` → exit `0` (`200`)
- `openspec validate 008-table-improve --strict` → exit `0` (`Change '008-table-improve' is valid`)

#### Защищённые файлы (без изменений, `sha256sum` совпадает с baseline)
- `Makefile`: `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`
- `services/backend/Makefile`: `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`
- `AGENTS.md`: `c241cb89066dece5f538bcf0c71811001dea1ef281e95755175d062f329d7630`
- `docs/tasks/008_table_improve.md`: `4dd6040874cf246f3766ed1c5e66d9b5cea3a35f392b4d03888993de1fdaf6f0`

#### Примечания и риски
- При первом прогоне `test_contract` обнаружилось попадание cookie-параметра `access_token` в `parameters` маршрута `GET /projects` — тест уточнён фильтрацией `param.get("in") == "query"`.
- При первом прогоне `ProjectsScreen.test.tsx` селектор `findByLabelText("Не определено")` совпал с ячейкой `beta` и чекбоксом в popover — уточнён до `findByRole("checkbox", { name: "Не определено" })`.
- Playwright E2E (`npm run test:e2e`) не запускался в рамках этого прохода (не требовался в чеклисте обязательных проверок роли `backend`, однако `e2e/smoke.spec.ts` обновлён под 4 колонки, поле `language` и новый формат дат).
- Breaking для `meta.json` с наивными датами: все реальные проекты `PresentationMaster` уже соответствуют ISO 8601 с часовым поясом.
- Исходные untracked файлы (`docs/briefs/008_table_improve.md`, `docs/tasks/008_table_improve.md`, `openspec/changes/008-table-improve/**`) сохранены; `openspec archive`, bump версии, `git commit`/`tag`/`push` не выполнялись.

#### Handoff для `quality_gate`
Задача `008_table_improve` готова к проверке `quality_gate`: все пункты `tasks.md` выполнены, backend и frontend проверки зелёные, оба контейнера пересобраны и запущены (`:8400` healthy, `:3400` отвечает `200`).

## Quality_gate

### Проход 1 — 2026-12-18

**Вердикт:** **PASS** (принято к следующей команде; не «закрыто/выпущено»).

#### Проверенные файлы и baseline
- `HEAD`: `af6cd293ea2e3ced8dcb3bdefcd7b148a785610b` (ветка `main`) — совпадает с baseline.
- `git diff --stat`: `28 files changed, 1369 insertions(+), 140 deletions(-)`, все изменения в согласованном write scope (`services/backend`, `services/frontend`, `docs/CHANGELOG.md`, `docs/instructions/backend.md`, `docs/instructions/frontend.md`).
- Защищённые файлы не изменены (`sha256sum` совпадает с baseline):
  - `Makefile`: `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`
  - `services/backend/Makefile`: `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`
  - `AGENTS.md`: `c241cb89066dece5f538bcf0c71811001dea1ef281e95755175d062f329d7630`
  - `docs/tasks/008_table_improve.md`: `4dd6040874cf246f3766ed1c5e66d9b5cea3a35f392b4d03888993de1fdaf6f0`
- Не тронуты: `.docker-compose/docker-compose.backend.yml` (секции `environment:` нет), `openspec/specs/**`, generated OpenSpec skills, чужие секции брифа, репозиторий `/srv/PresentationMaster` (чистый `HEAD: 4ebed2a`).
- Прочитаны и сверены с контрактом и решениями `1A, 2A, 3B, 4A`: `AGENTS.md`, `.agents/skills/project-pipeline/SKILL.md`, `agents/quality_gate.md`, `.agents/skills/frontend/SKILL.md`, `docs/instructions/frontend.md`, `docs/tasks/008_table_improve.md`, `docs/briefs/008_table_improve.md`, артефакты `openspec/changes/008-table-improve/` (`proposal.md`, `design.md`, `tasks.md`, все 5 `specs/**/spec.md`), полный diff `services/backend`, полный diff `services/frontend` (включая `src/lib/date.ts`, `src/lib/text.ts` и их тесты), `docs/CHANGELOG.md`, `docs/instructions/backend.md`, `docs/instructions/frontend.md`.

#### Независимые проверки и exit code
- `git rev-parse HEAD && git branch --show-current && git status --porcelain=v1 -uall && git diff --stat && sha256sum Makefile services/backend/Makefile AGENTS.md docs/tasks/008_table_improve.md` → exit `0`
- `uv run --directory services/backend ruff check . && uv run --directory services/backend ruff format --check . && (cd services/backend && sh scripts/check-format-excludes.sh) && make lint && uv run --directory services/backend basedpyright` → exit `0` (`ruff check`: All checks passed; `ruff format --check`: 77 files already formatted; `mypy`: 0 issues in 77 source files; `flake8`: 0 issues; `basedpyright`: 0 errors, 0 warnings, 0 notes)
- `make test` → exit `0` (`195 passed`, coverage всего `src`: `99.65%`, `1152` stmts / `4` miss; `omit` в `services/backend/pyproject.toml` отсутствует)
- In-process проверка OpenAPI и рантайма с `DEBUG=true` (`PYTHONPATH=src uv run --directory services/backend python - <<'PY' ...`) → exit `0` (`IN-PROCESS OPENAPI & RUNTIME CHECKS: OK`: без `PUT`/`PATCH`, без `422`, ответы `200/400/401/404/500`, query-параметры `language`/`name`/`description`/`sort_by`/`sort_dir` с русскими описаниями, `enum` для `ProjectLanguage`/`ProjectSortBy`/`SortDir`, `format: date-time` для дат, `ProjectSource` отсутствует, перезапись `language` в списке и карточке, нормализация дат в UTC `Z`, пропуск наивных/числовых дат в списке и `500` в карточке без traceback, `400` со строковым `detail` без traceback на `language=RU`/`en`, `sort_dir=desc`, `name=[`, `description` длины 201, `name="a"+" "*200`; `200` на `name="a"*200`, `name=" "*201`, `language=`, `language=&language=EN`, сортировка по языку `asc`/`desc`)
- `npm --prefix services/frontend run lint && npm --prefix services/frontend run typecheck && npm --prefix services/frontend test && npm --prefix services/frontend run build` → exit `0` (`eslint` и `tsc --noEmit` чисто; Vitest: `22 passed (22)`, `115 passed (115)`; Next.js `16.5.3` Turbopack build успешен)
- Проверка DST (`TZ=America/New_York node --input-type=module -e ... && TZ=America/New_York npm --prefix services/frontend exec -- vitest run src/lib/date.test.ts`) → exit `0` (`DST CHECKS: OK`, 23-часовой и 25-часовой дни перехода на летнее/зимнее время обработаны корректно; `1 passed`, `3 passed`)
- Живой smoke-чек контейнеров (read-only):
  - `docker ps --format ...` → exit `0` (`teachloom-backend-service` Up, healthy, `0.0.0.0:8400->8000/tcp`; `teachloom-frontend-service` Up, `0.0.0.0:3400->3400/tcp`)
  - `docker inspect --format '{{.RepoTags}} {{.Created}}' teachloom-backend:latest teachloom-frontend:latest` → exit `0` (образы собраны `2026-12-18T21:07:40+03:00` и `2026-12-18T21:07:56+03:00`, позже самого свежего изменённого файла в `services/` — `21:07:08+03:00`)
  - `docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400` → exit `0` (`0.0.0.0:3400`)
  - `curl -fsS http://127.0.0.1:8400/health` → exit `0` (`{"status":"ok"}`)
  - `curl -fsS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3400/` → exit `0` (`200`)
  - `curl -fsS http://127.0.0.1:8400/openapi.json` → exit `0` (`query_params: ['description', 'language', 'name', 'sort_by', 'sort_dir']`, `responses: ['200', '400', '401', '404', '500']`, `ProjectLanguage: ['', 'EN', 'CN']`, `ProjectCard.created_at.format: date-time`)
- Статические проверки архитектуры, импортов, `types`-слоя, хардкода URL, лишних форматтеров дат и секретов (`rg`) → exit `0` (нарушений нет; единственное упоминание `127.0.0.1:8400` — текст примера в сообщении об ошибке `services/frontend/src/lib/config.ts:56`; в `services/frontend/src/features/projects/` ровно 4 каталога `app`, `hooks`, `services`, `ui`)
- `git -C /srv/PresentationMaster status --short && git -C /srv/PresentationMaster rev-parse --short HEAD` → exit `0` (пустой status, `4ebed2a`)
- `openspec validate 008-table-improve --strict` → exit `0` (`Change '008-table-improve' is valid`); все чекбоксы `tasks.md` (`1.1–4.2`) отмечены `- [x]` и соответствуют факту.

#### Дефекты
Блокирующих и неблокирующих дефектов, нарушающих контракт, `agents/quality_gate.md`, `SKILL.md` или согласованные артефакты `008-table-improve`, не выявлено.

#### Некритичные наблюдения и ограничения проверки (без блокировки)
- Playwright E2E (`npm run test:e2e`) не запускался; `services/frontend/e2e/smoke.spec.ts` проверен статически (соответствует 4 колонкам, полю `language`, кнопке «Сбросить» `disabled`, клику по `td.nth(2)` и полям Drawer).
- В `services/frontend/src/lib/date.test.ts` нет отдельного unit-теста на переход DST (поведение подтверждено дополнительной проверкой под `TZ=America/New_York`).
- В `services/frontend/src/features/projects/services/projects.ts` `ProjectLanguageSchema` не имеет отдельного `satisfies z.ZodType<ProjectLanguage>`, однако его соответствие типу проверяется через `ProjectCardSchema satisfies z.ZodType<ProjectCardDto>`.
- В `services/frontend/src/features/projects/ui/ProjectsTable.tsx` `SortIndicator` использует статические `ariaLabel` («Сортировать по языку» и т.п.) без озвучивания текущего состояния `asc`/`desc` (при этом `data-state` обновляется), что соответствует `design.md` и `tasks.md` 3.1.
- Запись в `docs/CHANGELOG.md` размещена строго под верхним разделом `## Не выпущено`, без bump версии.

#### Статус завершения
Архивирование/sync main specs/коммиты/теги/релиз/закрытие **не выполнялись**.
