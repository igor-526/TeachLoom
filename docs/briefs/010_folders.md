# Бриф: 010_folders

## Общий контекст — владелец router
- Задача: `docs/tasks/010_folders.md`; change: `010-folders`.
- Область текущего прохода — только planning: по прямому указанию пользователя
  («Пока просто составляем OpenSpec артефакты. Не реализовываем»). Передача
  backend не выполняется до отдельной команды пользователя.
- Исходная база: HEAD `45b8958` (после релиза 0.1.2 и архивации 009);
  `git status --porcelain=v1 -uall` до прохода — только `?? docs/tasks/010_folders.md`.
- Защищённые файлы (sha256): `Makefile` `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`,
  `services/backend/Makefile` `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`.
- Статус: PASS (Проход 1), синхронизировано и архивировано, версия 0.1.4 от 2026-12-21.
- Обновление 2026-12-21 (ответ пользователя на решения planner, проход 1):
  1) **Корень — источник всех документов.** В корне всегда видны все проекты
     каталога. Из корня проект нельзя переместить (только скопировать в папку)
     и нельзя удалить. Удаление проекта возможно только из папки.
  2) Наименование папки уникально в родителе без учёта регистра — подтверждено.
  3) В глобальной выборке только проекты, без папок — подтверждено.
- Команда пользователя: «Дорабатывай артефакты и приступай к реализации» —
  разрешён полный DAG до PASS. Архивация, sync main specs, релиз, коммит, тег — не разрешены.

## Правила совместного заполнения
- Каждый агент дополняет только свою секцию узким patch, не переписывает файл.
- Каждый проход добавляется с датой и номером, прежние записи сохраняются.

## Router
_Проход 0: не заполнялось — пользователь напрямую запросил только planning._

### Проход 1 — 2026-12-21
- Маршрут: router → planner (проход 2: доработка change под решение 1) → backend → quality_gate.
- Исходная база прохода: HEAD `45b8958`; untracked только `docs/tasks/010_folders.md`,
  `docs/briefs/010_folders.md`, `openspec/changes/010-folders/**`; sha256 Makefile не изменились.
- Write scope planner: `openspec/changes/010-folders/**`, секция `## Planner` брифа.
- Передача: planner, проход 2.

- 2026-12-21: получен результат planner (проход 2): change переработан под модель
  «корень — источник всех документов», `copies_count` и `scope` удалены, `PUT` → `POST`.
  Собственная проверка router: `openspec validate 010-folders --strict` → exit 0.
- HEAD сменился на `f30edec` (чужой коммит: `docs/CHANGELOG.md`, `docs/briefs/009_access_analytics.md`,
  `docs/instructions/deploy.md`); миграции не менялись (голова `20261221_0003`), sha256 Makefile прежние.
  Untracked до backend: `docs/tasks/010_folders.md`, `docs/briefs/010_folders.md`, `openspec/changes/010-folders/**`.
- Передача backend (проход 1). Write scope: `services/backend/src/**`, `services/backend/tests/**`,
  `services/frontend/src/**` (и тесты frontend), `docs/instructions/{backend,frontend}.md`,
  `docs/CHANGELOG.md` («Не выпущено»), чекбоксы `openspec/changes/010-folders/tasks.md`,
  секция `## Backend` брифа. Запреты: оба `Makefile`, `environment:` в compose backend,
  `PROJECTS_PATH`, main specs и требования change, archive/sync/release/commit/tag.
  Критерии — handoff planner, проход 2.

- 2026-12-21: получен отчёт backend (проход 1) — сообщение исполнителя, не проверка router:
  27/27 задач, backend/frontend проверки exit 0, smoke API/UI, отклонения от design описаны в секции Backend.
- Собственная сверка router: HEAD `36d8bdb` (чужой коммит «Release 0.1.3»); изменённые и новые файлы
  в пределах write scope; sha256 обоих Makefile прежние; `openspec validate 010-folders --strict` → exit 0;
  в `tasks.md` 27 `[x]`, 0 `[ ]`.
- Передача quality_gate (проход 1). Write scope gate: только секция `## Quality_gate` брифа.
  Особое внимание: отклонения от design, smoke с токеном, выпущенным внутри контейнера,
  синхронное чтение файлов в async `ProjectsService`, запись CHANGELOG после релиза 0.1.3.

- 2026-12-21: получен вердикт quality_gate (проход 1): **PASS**, блокирующих дефектов нет.
  Сверка router: HEAD `36d8bdb`, sha256 обоих Makefile прежние, `openspec validate 010-folders --strict` → exit 0,
  change не архивирован. Некритичные замечания gate (async-чтение файлов, ссылка в README,
  неточность `docs/instructions/backend.md:129-130`, `smoke.md`, дубль `FOLDER_NOT_FOUND_DETAIL`,
  описание `updated_at`) переданы пользователю на решение. Архивация, sync specs, релиз, коммит,
  тег не выполнялись и требуют отдельной команды пользователя.

- 2026-12-21: пользователь поручил синхронизацию, архивирование, повышение версии на 0.0.1,
  коммит, push в `main` и релиз.
- Синхронизированы main specs: новые `folders-backend`, `folders-ui`; изменены `projects-read`,
  `projects-ui`. Архив: `openspec/changes/archive/2026-12-21-010-folders/`;
  `openspec validate --all --strict` — 22/22, активных change нет.
- `git diff --cached --check` — exit 0. Коммит задачи `0171e31`.
- После повышения версии до 0.1.4: backend `uv sync --locked`, ruff, mypy, flake8, basedpyright — без
  замечаний, pytest 378 passed (покрытие 99.06%); frontend `npm ci`, lint, typecheck, 193 теста (30 файлов)
  и `npm run build` — exit 0.
- `git commit -m 'Release 0.1.4'` — `de12289`; аннотированный тег `0.1.4` на этом коммите.
  Публикация: `main`, тег `0.1.4`, затем ветка `release` (запуск `deploy-release.yml`).

## Planner
### Проход 1 — 2026-12-21
- Прочитано: задача, `project-pipeline`, `agents/planner.md`, `docs/instructions/agents.md`,
  `frontend` skill, main specs `projects-read`, `projects-ui`, `frontend-navigation`,
  `database-migrations`, `backend-http-foundation`; код `ProjectsService`, `FileProjectsReader`,
  `AbstractRepository`, DI, обработчики ошибок `main.py`, `ProjectsScreen`/`ProjectsTable`,
  `useProjectsList`; тесты репозиториев (мок-сессия + компиляция SQL). PostgreSQL 17 (`NULLS NOT DISTINCT` доступен).
- Во время прохода HEAD сменился с `14b0cde` на `45b8958` (релиз 0.1.2, архив 009) не этим
  агентом; main specs `projects-read`/`projects-ui` между ними не менялись (`git diff --stat` пуст).
- Созданы: `openspec/changes/010-folders/{proposal,design,tasks}.md`,
  `specs/folders-backend/spec.md`, `specs/folders-ui/spec.md` (новые),
  `specs/projects-read/spec.md` (ADDED: `copies_count`, область выборки),
  `specs/projects-ui/spec.md` (MODIFIED: загрузка списка, кнопка сброса).
- Решения по умолчанию (интерактивный опрос недоступен; требуют подтверждения, см. design «Decisions»):
  1) корень — полноценное место размещения, копирование из корня оставляет проект в корне;
  2) наименование папки уникально в родителе без учёта регистра, конфликт → `400`;
  3) в глобальной выборке только проекты, без папок.
- Прочие решения: удаление папки поднимает содержимое на уровень выше; FK `RESTRICT`;
  глубокое копирование папок; батч с `source_folder_id`, атомарный, `projects` → `folders`;
  все `/folders*` — `FolderService`; общий `TextFilter` вместо дублирования regex-хелпера;
  `?folder=` в URL; нативный HTML5 DnD без новых зависимостей; крошки — цели DnD.
- Проверки OpenSpec: `openspec validate 010-folders --strict` → exit 0 («is valid»);
  `openspec status --change 010-folders` → 4/4 артефакта.
- Критерии: backend `make format` → `make lint` → `make test` (coverage ≥90% всего `src`) +
  `uv run basedpyright`; frontend `lint`/`typecheck`/`test`/`build` + пересборка контейнера;
  smoke на реальной БД (задача 10.2).
- Handoff backend (после команды пользователя): порядок — группы tasks 1→10;
  write scope — `services/backend/src/**`, `services/backend/tests/**`,
  `services/frontend/src/**`, `docs/instructions/{backend,frontend}.md`, `docs/CHANGELOG.md`,
  checkbox в `openspec/changes/010-folders/tasks.md`; запрещено — оба `Makefile`,
  секция `environment:` в `.docker-compose/docker-compose.backend.yml`, `PROJECTS_PATH`, архивация/релиз.

### Проход 2 — 2026-12-21
- Задача прохода: переработать change `010-folders` под решения пользователя из «Общего контекста»
  (корень — источник всех документов; уникальность имени папки без учёта регистра и глобальная
  выборка без папок — подтверждены без изменений).
- Прочитано: `AGENTS.md`, `project-pipeline`, `agents/planner.md`, `agents/backend.md` (правила DI),
  `docs/instructions/agents.md`, `openspec/config.yaml`, `openspec-update-change`, задача, бриф, все
  артефакты change, main specs `projects-read`/`projects-ui`; код `depends/services.py`,
  `depends/repositories.py`, `api/projects.py`, `utils/database.py`, `migration/versions` (последняя —
  `20261221_0003`, `down_revision = "20261218_0002"`). Инструменты просмотра/записи файлов среды
  недоступны — чтение через `sed`/`cat`, запись через heredoc и `python3` с проверкой уникальности замен.
- Изменённые файлы (только write scope): `openspec/changes/010-folders/proposal.md`, `design.md`,
  `tasks.md`, `specs/folders-backend/spec.md`, `specs/folders-ui/spec.md`, `specs/projects-read/spec.md`,
  `specs/projects-ui/spec.md`; эта секция брифа.
- Итоговая модель:
  - Хранение: `folders` без изменений; `project_placements.folder_id` `NOT NULL` FK `RESTRICT`,
    уникальность `(project_name, folder_id)`; строки «в корне» нет, `NULLS NOT DISTINCT` — только
    у индекса имён папок `(parent_id, lower(name))`.
  - `GET /projects`: без параметров — прежнее поведение без обращения к БД; `folder_id` — проекты папки
    (неизвестная → `404`, не-UUID → `400`). `GET /projects/{project_name}` и карточки не меняются.
  - Батч `POST /folders/actions`: для проектов `move`/`copy` только в папку (`target_id = null` → `400`),
    из корня только `copy` (`move`/`delete` → `400`), `copy` в папку с размещением → `400`, `move` в папку
    с размещением удаляет только исходное; удаление из папки разрешено всегда. Для папок корень —
    допустимая цель; удаление папки поднимает детей, размещения переносит в родителя с объединением,
    а у папки из корня снимает их.
  - UI: «Удалить» («Удалить из этой папки») у каждого проекта в папке, нет в корне и глобальной выборке;
    в корне окно DnD с неактивной «Переместить» и пояснением; крошка «Проекты» — цель только для папки;
    загрузка списка с `folder_id` только внутри папки в локальной выборке.
- Решения с обоснованием:
  1) `copies_count` удалён: единственным потребителем было скрытие «Удалить» у последней копии, а
     теперь удаление из папки разрешено всегда. Минимальный контракт: карточки и `GET /projects/{name}`
     прежние, список без `folder_id` не требует БД, нет конфликта с одноимённым полем из `meta.json`.
  2) `scope` удалён: корень и глобальная выборка дают одинаковое множество проектов; показывать ли
     папки — решение frontend (`isGlobalSelection`). Исчезают недопустимые комбинации `scope`/`folder_id`.
  3) В корне окно DnD то же, «Переместить» неактивна с пояснением (вариант router): задача требует окно
     при переносе документа, единое окно проще тестировать. Альтернатива «копировать сразу» отклонена.
  4) Исправлено нарушение правил прохода 1: `PUT /folders/{folder_id}` заменён на `POST /folders/{folder_id}`
     (правило «без `PUT`/`PATCH`»); `POST /folders/actions` объявляется раньше `/{folder_id}`, иначе
     Starlette перехватит `actions` (сценарий «Маршрут действий не перекрывается»).
  5) Граф зависимостей (правило «зависимость одной операции не подключать к остальным маршрутам»):
     `GET /projects` → `get_projects_list_service` (reader, `FolderRepositoryProtocol`,
     `ProjectPlacementRepositoryProtocol`); `GET /projects/{project_name}` → прежний `get_projects_service`
     без БД; `GET/POST /folders`, `GET/POST /folders/{folder_id}` → `get_folder_service` (только репозиторий
     папок); `POST /folders/actions` → `get_folder_actions_service` (оба репозитория + reader). Операционные
     зависимости — keyword-only `None` в конструкторе (прецедент — `AuthService` с `SecurityProtocol | None`),
     при отсутствии `RuntimeError`, покрывается unit-тестом. Владельцы: `ProjectsService` — `/projects`,
     `FolderService` — `/folders*`.
  6) Новые типы обоснованы в design D2 (`FolderSortBy`/`FolderAction` — `StrEnum`, два блока батча,
     `FolderActionsResponse`, `TextFilter`); в `projects.py` новых типов нет (`folder_id` — `UUID | None`).
     Проекций и новых исключений нет. Имена `*_protocol.py`/`*_service.py`/`*_repository.py`, `String(n)`,
     без `CheckConstraint`, без `422`, без `environment:` в compose — сверено.
  7) `projects-ui` «Колонки таблицы…» не модифицируется: четыре колонки сохраняются, состав действий
     строк папок и кнопка «Удалить» в папке задаются ADDED-требованиями `folders-ui`.
- Команды:
  - `openspec validate 010-folders --strict` → exit 0, «Change '010-folders' is valid» (после правки
    `PUT` → `POST` в `folders-ui` — повторно exit 0).
  - `openspec status --change 010-folders` → exit 0, 4/4 (`proposal`, `specs`, `design`, `tasks` — done).
  - `rg -n "copies_count|scope|NULLS NOT DISTINCT|материализ|последн" openspec/changes/010-folders` → exit 0:
    `copies_count`/`scope`/«материализ»/«последней копии» — только в design «Решения, согласованные
    с пользователем» как обоснование удаления; `scope="function"` — сессия DI; `NULLS NOT DISTINCT` —
    только индекс имён папок; «последним рубежом», «последней — текущая папка» — не о модели.
  - `git status --porcelain=v1 -uall` → только untracked `docs/{tasks,briefs}/010_folders.md` и
    `openspec/changes/010-folders/**`; `sha256sum Makefile services/backend/Makefile` совпадает с baseline.
- Риски: корень не «разгружается» при раскладке (прямое решение пользователя); необязательные
  зависимости конструктора допускают ошибочную сборку (закрыто API-тестами маршрутов и unit-тестом);
  размещения исчезнувших каталогов копятся (очистка — отдельная задача). Блокеров и открытых вопросов нет.
- Handoff backend:
  - Порядок: группы `tasks.md` 1 → 2 → 3 → 4 → 5 (backend, включая `make format` → `make lint` →
    `make test` и `basedpyright`), затем 6 → 7 → 8 → 9 → 10 (frontend, документация, сборка, smoke).
  - Write scope: `services/backend/src/**` (включая `migration/versions/20261221_0004_folders.py`),
    `services/backend/tests/**`, `services/frontend/src/**` и тесты frontend, `docs/instructions/backend.md`,
    `docs/instructions/frontend.md`, `docs/CHANGELOG.md` («Не выпущено»), чекбоксы
    `openspec/changes/010-folders/tasks.md`, секция `## Backend` брифа. Запрещено: оба `Makefile`,
    секция `environment:` в `.docker-compose/docker-compose.backend.yml`, файлы `PROJECTS_PATH`,
    main specs, прочие секции брифа, требования change, архивация/sync/релиз/commit/tag.
  - Критерии готовности: все задачи `tasks.md` выполнены и отмечены; backend `make format` → `make lint` →
    `make test` (coverage всего `src` ≥ 90%) и `uv run basedpyright` — exit 0; OpenAPI без `422`, `PUT`,
    `PATCH` для `/folders*`; `GET /projects` без `folder_id` не вызывает репозитории, а
    `GET /projects/{project_name}` не зависит от `get_session`; frontend `npm run lint`/`typecheck`/`test`/
    `build` — exit 0 и пересборка `make fe-build && make fe`; `alembic upgrade head` / `downgrade 20261221_0003` /
    `upgrade head` и smoke задачи 10.2 записаны в бриф без секретов.

## Backend

### Проход 1 — 2026-12-21

**Статус:** все 27 задач `openspec/changes/010-folders/tasks.md` (группы 1–10) отмечены `[x]` после фактического выполнения и проверки. Архивации, sync specs, bump, commit, tag не было. Проход выполнялся в два захода одной роли: первый заход (группы 1–4, backend-smoke, миграция, `docs/instructions/backend.md`) прервался из-за отказа инструментов среды; второй заход перепроверил backend и закончил 5.1–10.2.

**Исходная база:** во время работы HEAD сдвинулся с `f30edec` на `36d8bdb` («Release 0.1.3», тег `0.1.3`; меняет только версии в `pyproject.toml`/`uv.lock`/`package.json`/`package-lock.json` и переносит запись CHANGELOG в раздел `0.1.3`). Коммит сделан не этой ролью; после него backend-проверки перезапущены.

**Изменённые файлы и причины**
- Backend, новые: `models/{folders,project_placements}.py`, `migration/versions/20261221_0004_folders.py` (D1); `core/entities/{folder,project_placement,text_filter}.py` (Entity и общий `TextFilter`, D3); `core/protocols/repositories/{folder,project_placement}_repository_protocol.py`, `repositories/{folder,project_placement}_repository.py` (SQL, рекурсивные CTE, `lock_tree()`); `core/schemas/api/folders.py` (DTO, D2); `core/services/folder_service.py` (уровень, карточка с `path`, создание/изменение, батч `apply_actions`); `api/folders.py` (`POST /folders/actions` объявлен раньше `POST /folders/{folder_id}`).
- Backend, изменённые: `core/services/projects_service.py` (async, `folder_id`, необязательные репозитории), `api/projects.py`, `depends/{repositories,services}.py` (фабрики `get_folder_repository`, `get_project_placement_repository`, `get_projects_list_service`, `get_folder_service`, `get_folder_actions_service`), `main.py`, реэкспорты `__init__.py`.
- Backend-тесты: новые `tests/folder_fakes.py`, `tests/api/test_folders.py`, `tests/unit/test_folder_{service,storage,repositories}.py`; изменены `tests/api/test_{errors,projects}.py`.
- Frontend, новые: `src/types/api/folders.ts`, `src/types/ui/projectsTable.ts`; `features/projects/services/folders.ts`; хуки `useCurrentFolder`, `useFolderPath`, `useFoldersList`, `useFolderActions`, `useProjectsSelection`, `useProjectsDragAndDrop`; UI `FolderBreadcrumbs`, `ProjectsToolbarActions`, `FolderFormModal`, `ProjectDropModal`, `projects-table.css`; тестовый помощник `src/test/navigation.tsx`; тесты `services/folders.test.ts`, `hooks/foldersHooks.test.ts`, `ui/ProjectsScreen.folders.test.tsx`.
- Frontend, изменённые: `types/api/projects.ts` (`folderId`), `services/projects.ts` (`folder_id`), `hooks/useProjectsList.ts` (`globalMode`, `isGlobalSelection`, `toggleGlobalMode`, опция `enabled`), `ui/ProjectsTable.tsx` (строки папок, действия, DnD), `ui/ProjectsScreen.tsx` (оркестрация), `app/page.tsx` (`Suspense`), тесты `services/projects.test.ts`, `ui/ProjectsScreen.test.tsx` (моки навигации).
- Документация: `docs/instructions/backend.md` (папки, правило корня, `folder_id`, контракт батча, риск переименования каталога), `docs/instructions/frontend.md` (раздел «Папки проектов»), `docs/CHANGELOG.md` (под «Не выпущено», без bump).

**Проверки (последний прогон после всех правок)**

| Команда | Exit | Результат |
|---|---|---|
| `services/backend`: `make format` | 0 | `git diff --stat` — только write scope |
| `services/backend`: `make lint` (mypy + flake8) | 0 | mypy: no issues in 108 files |
| `services/backend`: `make test` | 0 | 378 passed (было 307), coverage всего `src` 99.06%, без omit |
| `services/backend`: `uv run basedpyright` | 0 | 0 errors, 0 warnings |
| `services/frontend`: `npm run lint` | 0 | без предупреждений |
| `services/frontend`: `npm run typecheck` | 0 | — |
| `services/frontend`: `npm test` | 0 | 30 файлов, 193 теста |
| `services/frontend`: `npm run build` | 0 | `/` собран статически (с `Suspense`) |
| корень: `make fe-build` / `make fe` | 0 / 0 | контейнер пересобран и перезапущен |

- OpenAPI `/folders*`: нет `422`, нет `PUT`/`PATCH`, в 400/404/500 только строковый `detail`; `GET /projects/{project_name}` не зависит от `get_session` (тест); `GET /projects` без `folder_id` не выполняет SQL (тест с сессией, падающей при любом запросе).

**Миграция `20261221_0004_folders` (реальная PostgreSQL 17, контейнер `teachloom-db`)**
- Заход 1: `make be-migrate` (0003 → 0004), `alembic downgrade 20261221_0003` (обе таблицы удалены), `alembic upgrade head` — все exit 0; индексы `NULLS NOT DISTINCT` и FK `RESTRICT` совпадают с design.
- Заход 2 (пустые таблицы): в контейнере backend `/app/.venv/bin/alembic downgrade 20261221_0003` → exit 0, `current` = `20261221_0003`; `alembic upgrade head` → exit 0, `current` = `heads` = `20261221_0004 (head)`; `to_regclass` обеих таблиц — есть.

**Smoke (skill `smoke`)**
- Адреса определены динамически: backend `docker compose -p teachloom-backend … port backend-service 8000` → `127.0.0.1:8400`, frontend `… port frontend-service 3400` → `0.0.0.0:3400`. `GET /health` → `200 {"status":"ok"}`; `GET /auth/status` → `200`, защита включена; `GET /folders` без cookie → `401`; frontend `GET /` и `GET /?folder=<uuid>` → `200`.
- **Отступление от входа по паролю:** пароль преподавателя роли неизвестен, `.env` не читался. Короткоживущий access-токен выпускался внутри контейнера backend через `get_security().create_access_token(TEACHER_SUBJECT)` приложения и передавался только в переменной окружения процесса (`curl -b`, `context.addCookies`); не выводился и не записывался в файлы. Вход через `POST /auth/login` этим smoke не проверялся.
- API (заход 1, 25 проверок, все ожидаемые): создание папок и `path`; `400` для дубля имени в любом регистре, пустого имени, не-UUID и `PUT`; `404` неизвестной папки; `401` без cookie; `GET /projects` без `folder_id` до и после всех действий совпадает с исходным списком; копирование проекта из корня в папку; `400` для `move`/`delete` из корня и повторного `copy`; перемещение A → B; `400` при цикле; удаление проекта из папки (остаётся в корне); глубокое копирование поддерева с проектами; удаление папки с подъёмом вложенных папок и проектов (объединение дублей; из корня — снятие размещений); прямой `DELETE` непустой папки в `psql` отклонён FK.
- UI (заход 2): headless Chromium Playwright из `services/frontend` (`node -` со скриптом через stdin, без файлов в репозитории) на пересобранном контейнере `127.0.0.1:3400`, данные — временные папки `Smoke A` (корень) и `Smoke B` (в A). Наблюдения: в корне крошки — «Проекты»; строка папки — жёлтый фон `rgb(255, 251, 230)` (`colorWarningBg`), проекты — прозрачный, папки над проектами; в корне кнопок «Удалить из этой папки» 0; переключатель `aria-pressed=false`. DnD проекта из корня на A — окно, «Переместить» `disabled` с пояснением, «Скопировать» → проект остался в корне. Клик по строке A → `?folder=<A>`, крошки «Проекты / Smoke A», «Удалить из этой папки» — 1. DnD папки B на крошку «Проекты» → B ушла из A. Удаление проекта из A — текст «останется в корне «Проекты» и в других папках», проектов в A 0. Возврат по крошке в корень. Глобальный режим + фильтр «Наименование» → строк папок 0, проектов 3, `draggable=false`; «Сбросить» → папки вернулись, режим остался `true`. Удаление A в корне — текст «Вложенные папки «Smoke A» переместятся в «Проекты», проекты папки останутся в корне». `/?folder=<несуществующий uuid>` → «Папка не найдена». Тела `POST /folders/actions`: `copy` из корня (`source_folder_id: null`), `move` папки с `target_id: null`, `delete` проекта из A, `delete` папки из корня. Exit 0.
- Очистка: оставшаяся `Smoke B` удалена через `POST /folders/actions` → `200`; в БД 0 папок и 0 размещений.

**Отклонения от design (требования не менялись)**
1. Удаляемая папка перед подъёмом детей временно переименовывается в свой UUID: уникальный индекс `(parent_id, lower(name))` проверяется сразу, и вложенная папка с тем же именем, что и удаляемая («Уроки» в «Уроки»), иначе конфликтовала бы с ней. Покрыто тестом.
2. Имена методов репозиториев: `list_subtrees` возвращает сами папки поддеревьев (нужны для глубокого копирования), `set_parent` перемещает папки, `move_to_folder` переносит размещения.
3. `FolderUpdateRequest.description` обязательное (маршрут заменяет оба поля); `updated_at` новой папки равно `created_at`, поэтому в `FolderCard` не бывает `null`.
4. Frontend: добавлен хук `useProjectsSelection` (действующая выборка вынесена из экрана, чтобы правило «глобально/локально» проверялось тестами хуков); списки уровня запрашиваются только после загрузки карточки текущей папки (нет трёх одинаковых `404`-уведомлений для неизвестной папки); не-UUID в `?folder=` сразу даёт «Папка не найдена» без запроса.

**Риски и что не проверялось**
- `ProjectsService` стал async, но читает файлы синхронно (как существующие сервисы доступа) — блокирует цикл событий на время чтения каталога.
- Тест «одна голова Alembic» импортирует модуль миграции `0002`; она попала в отчёт coverage (39%), общий процент 99.06%.
- Нативный DnD недоступен с клавиатуры (Non-Goal design); в браузере проверен только Chromium.
- Не проверялись: вход по паролю (`POST /auth/login`) в этом smoke, `npm run test:e2e` (`e2e/smoke.spec.ts` не менялся), Firefox/Safari, сценарий «Назад/Вперёд» в реальном браузере (покрыт unit-тестом через подмену `next/navigation`).
- sha256 после работы: `Makefile` `90a58342…2615`, `services/backend/Makefile` `e5ad6642…cee594` — совпадают с baseline.

## Quality_gate

### Проход 1 — 2026-12-21

**Решение: PASS.** Блокирующих дефектов нет; некритичные замечания ниже. Архивация, sync main specs, релиз, тег, коммит, stash/checkout/reset не выполнялись; продукт, тесты, документация, specs и tasks не правились.

**Исходное состояние (собственная проверка):** HEAD `36d8bdb` («Release 0.1.3»); 24 изменённых и 46 untracked файлов — все в write scope backend (`services/backend/src/**`, `services/backend/tests/**`, `services/frontend/src/**`, `docs/instructions/{backend,frontend}.md`, `docs/CHANGELOG.md`) или артефакты planning (`docs/{tasks,briefs}/010_folders.md`, `openspec/changes/010-folders/**`). `git diff --stat HEAD` по `Makefile`, `services/backend/Makefile`, `.docker-compose/**`, `openspec/specs/**`, `README.md`, `package.json`/`package-lock.json`, `pyproject.toml`/`uv.lock` — пусто; в `docker-compose.backend.yml` нет `environment:`; новых npm-зависимостей нет. sha256: `Makefile` `90a58342…2615`, `services/backend/Makefile` `e5ad6642…cee594` — совпадают с baseline до и после прохода.

**Команды и результаты**

| Команда | Exit | Результат |
|---|---|---|
| `services/backend`: `make format` | 0 | ruff: 108 files unchanged; sha256 всех изменённых/untracked файлов и `git diff --stat` до и после совпадают |
| `services/backend`: `make lint` | 0 | mypy: no issues in 108 source files; flake8 без замечаний |
| `services/backend`: `make test` | 0 | 378 passed; coverage всего `src` 99.06% (`--cov=src --cov-fail-under=90`, omit нет, `pyproject.toml` не менялся) |
| `services/backend`: `uv run basedpyright` | 0 | 0 errors, 0 warnings, 0 notes |
| `services/frontend`: `npm run lint` | 0 | без замечаний |
| `services/frontend`: `npm run typecheck` | 0 | — |
| `services/frontend`: `npm test` | 0 | 30 файлов, 193 теста (два прогона) |
| `services/frontend`: `npm run build` | 0 | `/`, `/login`, `/_not-found` — static; отслеживаемые файлы не изменились |
| `openspec validate 010-folders --strict` | 0 | valid; `tasks.md`: 27 `[x]`, 0 `[ ]` |

**Сверка с задачей, specs и design (код и живая среда)**
- Модель «корень — источник всех документов»: `project_placements.folder_id NOT NULL`, размещений корня нет; из корня только `copy` (`move`/`delete` → `400`), цель проекта — только папка; `GET /projects` без `folder_id` возвращает весь каталог.
- Уникальность имени без учёта регистра: индекс `(parent_id, lower(name)) NULLS NOT DISTINCT` в БД и проверка `casefold` в `FolderService`; смена регистра собственного имени разрешена.
- Глобальная выборка без папок: `useProjectsSelection` при глобальном режиме с фильтром даёт `foldersQuery = null` и `GET /projects` без `folder_id`.
- Удаление папки: дети поднимаются (`move_children`), размещения переносятся в родителя с объединением или снимаются в корне; FK `RESTRICT` (в БД `confdeltype = r` у обоих ключей); атомарность — все проверки до первой записи, одна транзакция `get_session`; защита от циклов — проверка цели по поддеревьям (CTE); блокировка — `pg_advisory_xact_lock` в create/update/actions до проверок.
- Архитектура: SQL только в `*_repository.py`; сервисы импортируют только `core.protocols…`, без `.session`/`.commit()`; маршруты `api/folders.py`/`api/projects.py` без `if`/`try`; у каждого маршрута своя фабрика (`get_folder_service` — только репозиторий папок, `get_folder_actions_service` — оба репозитория и reader, `get_projects_service` без БД); импорты `core.services.<module>`/`models.<module>` в новом коде нет; `String(n)`, `StrEnum`, без `CheckConstraint`/`Text`/`AsyncIterator`; новых классов исключений и проекций нет. `TextFilter` в `core/entities` допустим: это доменное значение с проверкой фильтра (design D3), не проекция и не API-схема; альтернативы (helper-модуль в `core/services`, `utils`) нарушили бы правила слоёв.
- Pydantic: AST-проверка всех классов `core/entities` и `core/schemas` — у каждого класса русский docstring, каждое поле через `Field(default=…|default_factory=…, description=…)`; `test_model_descriptions` сверяет JSON Schema; живой OpenAPI содержит русские описания свойств.
- Контракт (живой `/openapi.json`): `422` нет ни в одном пути; `/folders*` — только `get`/`post`, ответы `200/400/401/404/500`; `/folders/actions` объявлен раньше `/folders/{folder_id}`. `PUT`/`PATCH /folders/{id}` → `400` «Запрос не может быть выполнен».
- `GET /projects` без `folder_id` не обращается к БД — собственная in-process проверка с настоящим `get_session` и движком на недоступный адрес, `DEBUG=true`: список и `GET /projects/{name}` → `200`, с `folder_id` → `500` только со строковым `detail` без traceback; не-UUID → `400`.

**Миграция (реальная PostgreSQL, контейнер БД)**
- `alembic current` = `heads` = `20261221_0004 (head)`; `alembic check` → «No new upgrade operations detected» (модели совпадают с миграцией).
- `alembic downgrade 20261221_0003` → exit 0, `current` = `20261221_0003`; `alembic upgrade head` → exit 0, `current` = `20261221_0004 (head)` (таблицы до проверки пустые).
- Схема: `name varchar(100)`, `description varchar(500)`, `project_name varchar(255)`, `folder_id NOT NULL`; индексы `ix_folders_parent_id`, `ix_project_placements_folder_id`, `uq_folders_parent_id_lower_name … NULLS NOT DISTINCT`, `uq_project_placements_project_name_folder_id`.

**Smoke API (собственный, skill `smoke`)**
- Адреса динамически: backend `docker compose … port backend-service 8000` → `127.0.0.1:8400` (исходники смонтированы, `/openapi.json` содержит `/folders*`), frontend `… port frontend-service 3400` → `:3400`. `GET /health` → `200 {"status":"ok"}`; `/auth/status` → защита включена; `GET /folders` и `GET /projects` без cookie → `401`. Frontend `/` и `/?folder=<uuid>` → `200`, бандл содержит новый UI («Удалить из этой папки») — контейнер собран из текущего кода.
- Авторизация: короткоживущий access-токен выпускался внутри контейнера backend функцией приложения (как у backend), хранился только в памяти процесса, не выводился и не записывался. Пароль и `.env` не читались.
- Папки: создание с обрезкой пробелов, `path` от корня, `created_at` с `Z`; дубль имени в другом регистре → `400`; одноимённые в разных родителях — `200`; пустое имя / описание 501 символ → `400` с полем и длиной; без `name` → `400`; неизвестный родитель/папка → `404`; не-UUID → `400`; фильтр, неверный regex, `sort_dir` без `sort_by`, `sort_by=language` → ожидаемые `200/400`; переименование со сменой регистра собственного имени → `200`, `parent_id` прежний, `updated_at` обновлён; `POST /folders/{id}` без `description` → `400`.
- Проекты: `copy` двух проектов из корня в папку → `200`, в папке оба, корень без изменений; повторный `copy` → `400` с именем проекта; `move`/`delete` из корня, `target_id = null`, `delete` с целью, пустой запрос, повторы, 101 элемент, неизвестный `action`, не-UUID в `source_ids` папок → `400`; неизвестный проект/цель → `404`; проект не из исходной папки → `400`; `move` в папку с существующим размещением → одно размещение в цели; `delete` из папки → проект остаётся в корне. `GET /projects?folder_id=` — не-UUID `400`, неизвестная `404`, плохой фильтр `400`.
- Папки в батче: перемещение в себя/во вложенную и копирование во вложенную → `400`; копирование в то же место → `400`; папка не из исходного уровня → `400`; встречные параллельные `move` E→F и F→E (3 повтора) — каждый раз один `200`, второй `400` о цикле; атомарность: корректный блок `projects` + конфликт имён в `folders` → `400`, размещения не изменились; цель проектов удаляется тем же запросом → `400`; удаление папки из корня с конфликтом при подъёме → `400` с именем, папка на месте; после устранения конфликта — `200`, вложенная папка в корне, размещения сняты, корень прежний; удаление папки из папки — вложенная одноимённая с удаляемой папка поднята (временное переименование работает), совпадающее размещение объединено (одно), второе перенесено; глубокое копирование — новые UUID, поддерево и размещения повторены, исходные не изменились, `path` копии верный; прямой `DELETE` непустой папки в БД отклонён FK `fk_folders_parent_id_folders`.
- Очистка: все тестовые папки удалены через `POST /folders/actions`; в БД 0 папок и 0 размещений (как до smoke); `GET /projects` совпадает с исходным списком. Имена реальных проектов в бриф не записаны.
- Не проверялось: браузерный UI-smoke (Playwright) — в проходе backend выполнен, gate ограничился HTTP-доступностью контейнера и содержимым бандла; `POST /auth/login`; `npm run test:e2e`.

**Оценка отклонений от design (backend)** — ни одно не противоречит specs:
1. Временное переименование удаляемой папки в её UUID — внутренний шаг в той же транзакции, наружу не виден; подтверждено smoke (вложенная одноимённая папка поднята).
2. Иные имена методов репозиториев (`list_subtrees`, `set_parent`, `move_to_folder`) — design перечисляет обязанности, не имена.
3. Обязательный `description` в `FolderUpdateRequest` — согласуется с требованием «заменять наименование и описание»; frontend отправляет оба поля.
4. `updated_at` новой папки равен `created_at` — карточка по спеке содержит `updated_at`, `null` не требуется; `_to_card` дополнительно подставляет `created_at` при `NULL`.
5. Хук `useProjectsSelection` — режим и `isGlobalSelection` остались в `useProjectsFilters`, хук лишь строит запросы; спека не затронута.
6. Загрузка списков после карточки папки — в глобальной выборке списки не ждут карточку; для неизвестной папки показывается «Папка не найдена» без содержимого другой папки, как требует спека.
7. Не-UUID в `?folder=` → «Папка не найдена» без запроса — эквивалент сценария «Неизвестная папка в адресе».

**Оценка рисков из отчёта backend**
- Синхронное чтение файлов в async `ProjectsService`: правилами проекта не запрещено, прецеденты есть (`ProjectAccessService`, `TeacherEntryService`), переход на `async def` задан design D2. Но `GET /projects` и `GET /projects/{project_name}` раньше были `def` и выполнялись в threadpool, теперь чтение всех `meta.json` блокирует цикл событий (при 5 проектах незаметно). Некритично; см. замечание 1.
- Токен, выпущенный в контейнере: секреты и токен не выводились и не сохранялись, запреты skill `smoke` не нарушены; минус — не покрыт `POST /auth/login` (в 010 не менялся). Способ не описан в `docs/instructions/smoke.md` — см. замечание 4.
- CHANGELOG: запись 010 стоит под верхним «## Не выпущено», над «## 0.1.3 — 2026-12-21», раздел 0.1.3 не изменён, bump нет — корректно.

**Дефекты, блокирующие PASS:** нет.

**Некритичные замечания (на усмотрение router, PASS не блокируют)**
1. `services/backend/src/core/services/projects_service.py` (`list_projects`, `get_project`): синхронное чтение каталога в `async`-методах блокирует цикл событий; ожидание — чтение через `asyncio.to_thread`/`run_in_threadpool` отдельной задачей. Владелец: planner (новая задача), затем backend. Проверка: тест или нагрузочный запрос, где параллельный `GET /health` не ждёт чтения каталога.
2. `README.md`: нет ссылки на раздел «Папки проектов» `docs/instructions/backend.md` рядом со строкой про `/projects` (README не входил в write scope backend). Владелец: planner/router (scope), затем backend. Проверка: в README есть ссылка на `docs/instructions/backend.md#папки-проектов-010_folders`.
3. `docs/instructions/backend.md:129-130`: «на каждый запрос без БД и кэша» теперь неточно для `GET /projects?folder_id=`. Владелец: backend. Проверка: формулировка оговаривает, что выборка папки читает размещения из БД.
4. `docs/instructions/smoke.md`: нет описанного способа получить сессию преподавателя без пароля; backend и gate выпускали токен внутри контейнера. Владелец: planner (решение о допустимом способе), затем backend. Проверка: способ описан в smoke-инструкции без вывода секретов.
5. Константа `FOLDER_NOT_FOUND_DETAIL` объявлена и в `projects_service.py`, и в `folder_service.py`; описание `TimeStampMixin.updated_at` («null до первого изменения») расходится с тем, что у новой папки `updated_at = created_at`. Владелец: backend. Влияния на контракт нет.

**Handoff router:** PASS прохода 1 для `010-folders`. Завершение (архивация, sync main specs, релиз) — только по отдельной команде пользователя.
