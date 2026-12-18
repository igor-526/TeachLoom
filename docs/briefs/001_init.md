# Бриф: 001_init

## Общий контекст — владелец router

- **Задача:** `docs/tasks/001_init.md`; **change:** `001-init` (`openspec/changes/001-init`).
- **Режим выполнения:** по прямому указанию пользователя на первой задаче агентный пайплайн временно игнорировался, так как сам пайплайн требовал очистки от артефактов `Scripter`. После выполнения инициализации пользователь запросил оформить бриф и необходимые спецификации OpenSpec.
- **Область:**
  - установка и инициализация OpenSpec с генерацией артефактов на русском языке;
  - очистка агентного пайплайна, skills, адаптеров и документации от упоминаний `Scripter`, Celery/Redis, расписаний и старых портов (`8010`/`3300`/`3301`);
  - очистка `services/backend` до чистого скелета Clean Architecture, фиксация Python `3.15.3`, обновление зависимостей (`uv.lock`), удаление Celery/Redis, начальная миграция Alembic `20261217_0001`, порт `8400`;
  - очистка `services/frontend` до чистого CSR-скелета Next.js App Router + Ant Design, обновление зависимостей (`package-lock.json`), порты `3400` (Docker) и `3401` (`npm run dev`), базовый Playwright E2E smoke;
  - обновление метафайлов, `.env.example`, `.gitignore`, Dockerfiles, `.docker-compose/*.yml` и корневого `Makefile`;
  - проверка возможности запуска Playwright (Chromium и системные библиотеки).
- **Согласованные решения:**
  - OpenSpec инициализирован в `openspec/` со схемой `spec-driven`; в `openspec/config.yaml` зафиксирован русский язык для всех артефактов (структурные заголовки и `SHALL`/`MUST` — на английском).
  - В backend зафиксирован Python `3.15.3`, удалены `celery[redis]` и `celery-types`, `flake8` перенесён в `dev`, усилена валидация `CORS_ORIGINS` (JSON-объекты отклоняются).
  - В frontend зафиксирован `typescript@^6.0.3` (из-за `peerOptional` в `eslint-config-next@16.5.3`), из `services/frontend/Dockerfile` убран `--legacy-peer-deps` (`npm ci`).
  - Существующий Docker volume `teachloom_db_data` сохранён без удаления; внутри него создана чистая БД `teachloom` (см. риск ниже).
  - Корневой `Makefile` расширен по требованию задачи (`be-migrate`, `fe-build`, `fe-build-nc`, `fe`, `fe-attach`, `fe-dev`; удалён `be-worker-restart`).
- **Запреты:**
  - не читать и не записывать содержимое `.env` и любые секреты;
  - не удалять и не пересоздавать `teachloom_db_data` без прямой команды пользователя;
  - не выполнять синхронизацию delta specs в `openspec/specs/`, архивирование change, git-коммит, тег, push, смену ветки или bump/выпуск версии без отдельной прямой команды пользователя (`.agents/skills/completion/SKILL.md`).
- **Критерии приёмки:**
  - OpenSpec установлен, `openspec/changes/001-init` проходит `openspec validate 001-init --strict --no-interactive`;
  - в репозитории отсутствуют лишние упоминания `Scripter` вне исторической записи `docs/CHANGELOG.md`, исходной задачи `docs/tasks/001_init.md` и описательного контекста `openspec/changes/001-init/`;
  - backend собирается и запускается на `:8400`, отвечает на `/health` (200), отдаёт единый безопасный формат `{"detail": "..."}` на 404/400, имеет начальную миграцию `20261217_0001`;
  - frontend собирается и запускается на `:3400` (Docker) и `:3401` (`npm run dev`), отвечает HTTP 200 с `<title>TeachLoom</title>`;
  - Playwright E2E готов к запуску в Chromium;
  - `.env` игнорируются git, а все `.env.example` отслеживаются;
  - заполнен бриф `docs/briefs/001_init.md`.
- **Исходная база (зафиксировано `2026-12-17`):**
  - Ветка: `main`; `HEAD`: отсутствует (`your current branch 'main' does not have any commits yet`).
  - `git status --porcelain=v1 -uall`: 156 untracked файлов до записи этого брифа (148 до создания `openspec/changes/001-init/` + 8 файлов `openspec/changes/001-init/`; после создания `docs/briefs/001_init.md` — 157 untracked файлов).
  - Распределение по верхним каталогам (156 файлов до записи брифа): `.agents` (15), `.claude` (6), `.cursor` (1), `.docker-compose` (4), `.gitignore` (1), `AGENTS.md` (1), `Makefile` (1), `README.md` (1), `agents` (5), `docs` (9), `openspec` (11), `services` (101).
  - Проверка игнорирования (`git check-ignore -v`):
    - игнорируются: `.docker-compose/.env` (`.gitignore:16:.env`), `services/backend/.env` (`services/backend/.gitignore:110:.env`);
    - не игнорируются (доступны git): `.docker-compose/.env.example`, `services/backend/.env.example` (`.gitignore:31:!**/.env.example`), `services/frontend/.env.example` (`services/frontend/.gitignore:35:!.env.example`).
- **Контрольные суммы SHA256 защищённых и ключевых файлов (секреты не читались, `2026-12-17`):**

| Файл | SHA256 |
|---|---|
| `Makefile` | `8d63e195d8ab7e66c8813d07cb7bccd6e87ccbbf7db83b2a56314a950da463dd` |
| `services/backend/Makefile` | `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594` |
| `.gitignore` | `390cfc02d7299bda7609a7732860dba1d61f1303a91013fd9fa1fad4e9468b67` |
| `services/backend/.gitignore` | `2da4521ce3ad8556ad3a9f718b4dbdaa46c59f967d3f2645bd1d84c67c4990dd` |
| `services/frontend/.gitignore` | `8dffedf072deec9664a91bef44a426811e595b44cd5a6a82c59dcd744f4bb8ba` |
| `.docker-compose/.env` | `4dcda909996d71c8f7e3b202ce2206e1a1f482b8f9c0e2a5976f72aba6af2850` |
| `services/backend/.env` | `1b71b2cecb4d6452a19d5f9e5ec12d32f6e76891668f5f5793ba64e08d0faa0c` |
| `.docker-compose/.env.example` | `65cb94efd796ba27e13043574698346be985b06eee3dacc2cc6d774b23563fee` |
| `services/backend/.env.example` | `eeebb26ed15541cf52534b1d14ca59abe23615ff576610298eb2eb52706a5bcf` |
| `services/frontend/.env.example` | `31cfc5bc7b44346e62a91f6974f77dd056cde49c8c312bd82449a6ed6d93b5e9` |
| `.docker-compose/docker-compose.infra.yml` | `61f17b7f4e13df31deb447a58a3806a3541f4a0346542add730f8834e8aa3d4a` |
| `.docker-compose/docker-compose.backend.yml` | `76f54904a08642b764bf8ce9cf2afae1de7f3955f5ca551e3f4523c2d18db794` |
| `.docker-compose/docker-compose.frontend.yml` | `e420aba3c17025bb73d2ce3b61f33187c80b46a436bce5c42062831d5b50c5af` |
| `docs/tasks/001_init.md` | `a6d5c4c2e478a9dcf88bf9a42a00b9c924194e0337c1872a2cc6c3b9bff32e03` |
| `openspec/config.yaml` | `ee7f819901be5310376a4b6368feab4b170c6b220852cb205c24930925ee8fae` |

- **Окружение (проверено `2026-12-17`):**
  - Инструменты на хосте: `openspec 2.4.1`, `node v26.15.1`, `npm 11.21.3`, `uv 0.13.17`, Python (`.python-version`) `3.15.3`.
  - Docker-образы (базовые): `python:3.15.3-slim` (backend), `node:26-alpine` (frontend).
  - Запущенные контейнеры (`docker ps`):
    - `teachloom-frontend-service` — `0.0.0.0:3400->3400/tcp` (`Up`)
    - `teachloom-backend-service` — `0.0.0.0:8400->8000/tcp` (`Up`, `healthy`)
    - `teachloom-db` — `0.0.0.0:5473->5432/tcp` (`Up`)
  - Сеть `teachloom_network`: подключены `teachloom-backend-service`, `teachloom-db`, `teachloom-frontend-service`.
  - Volume `teachloom_db_data` (`docker volume inspect`): сохранён с label `com.docker.compose.project=scripter-infra` (создан ранее под `scripter-infra`, версия Compose `5.8.1`).
- **Статус передачи и текущая роль:** синхронизировано в `openspec/specs/` (`backend-http-foundation`, `database-migrations`, `frontend-shell`, `local-runtime-orchestration`) и архивировано в `openspec/changes/archive/2026-12-18-001-init/` по прямой команде пользователя (2026-12-18, без `quality_gate` — bootstrap-исключение подтверждено пользователем; `frontend-shell` согласована с приоритетом `004-frontend`). Коммит, bump версии, тег, push и смена ветки **не** запрашивались и **не** выполнялись.

## Правила совместного заполнения

- Общий файл совпадает именем с задачей (`docs/briefs/001_init.md`).
- Каждый агент дополняет только свою секцию узким patch, не переписывает файл и не стирает прежние проходы.
- Общий контекст изменяет только `router`; другие роли ссылаются на него и записывают новые решения у себя.
- Отдельно фиксируются собственные проверки и сведения из предыдущих проходов, точные команды и exit code. Секреты и содержимое `.env` не копируются.

## Router

### Проход 1 — 2026-12-17

- **Маршрут:** нестандартный (прямое выполнение по указанию пользователя для bootstrap-задачи `001_init` без прогона DAG); целевой маршрут для дальнейших задач — `router → planner → backend → quality_gate`.
- **Область записи в этом проходе:** `openspec/changes/001-init/*` (создано ранее, дооформлено/провалидировано сейчас) и `docs/briefs/001_init.md`. Продуктовый код и защищённые конфиги в ходе оформления брифа и валидации спеков не изменялись.
- **Следующий шаг (на усмотрение пользователя):**
  1. При необходимости — запустить независимую проверку `quality_gate` с записью в секцию `## Quality_gate`.
  2. По отдельной прямой команде пользователя — выполнить финальную синхронизацию delta specs в `openspec/specs/`, архивирование `openspec/changes/001-init` и создание первого git-коммита.

### Проход 2 — 2026-12-18 (завершение: sync, archive)

- **Основание:** прямая команда пользователя «Синхронизируй и заархивируй change 001 и 003» и явное подтверждение по `001-init`: «004 в приоритете. Боковое меню будет. На проход забиваем».
- **Отступление от `completion` skill (подтверждено пользователем):** независимый `quality_gate` для `001-init` не запускался (bootstrap-исключение; код уже закоммичен в `27524fa`).
- **Разрешение конфликта с `004-frontend`:** исходный delta-файл `openspec/changes/archive/2026-12-18-001-init/specs/frontend-shell/spec.md` сохранён без изменений как исторический артефакт; при создании `openspec/specs/frontend-shell/spec.md` в требовании `Общая оболочка приложения и стартовая страница` и сценарии `Открытие главной страницы` сняты противоречащие `004-frontend` формулировки («без бокового меню», отсутствие `aside`/`navigation`, пустая стартовая заглушка) с отсылкой к `frontend-navigation` и `projects-ui`.
- **Синхронизация main specs (`openspec-sync-specs`):**
  - Использованы ранее полученные без ошибок входные данные `openspec list --json` (`completedTasks: 17`, `totalTasks: 17`, `status: "complete"`), `openspec status --change "001-init" --json` (`isComplete: true`, 4/4 артефакта `done`), `openspec instructions archive --change "001-init" --json` (`lifecycle`/`lifecycleError` отсутствуют), `openspec instructions specs --change "001-init" --json` (`rules` отсутствуют).
  - Созданы 4 новые main specs (`# <capability> Specification`, `## Requirements`, `## Purpose` перенесён дословно):
    - `openspec/specs/backend-http-foundation/spec.md` (4 требования);
    - `openspec/specs/database-migrations/spec.md` (3 требования);
    - `openspec/specs/frontend-shell/spec.md` (3 требования, с согласованием требования `Общая оболочка приложения и стартовая страница` с `004-frontend`);
    - `openspec/specs/local-runtime-orchestration/spec.md` (4 требования).
  - `diff -u` подтвердил, что для `backend-http-foundation`, `database-migrations` и `local-runtime-orchestration` изменены только заголовки `# Spec Delta` → `# <capability> Specification` и `## ADDED Requirements` → `## Requirements`, а для `frontend-shell` — дополнительно только указанные строки первого требования и первого сценария.
  - `openspec validate --specs` (exit `0`) и `openspec validate --specs --strict` (exit `0`) → `Totals: 10 passed, 0 failed (10 items)`.
- **Архивирование (`openspec-archive-change`):**
  - Проверено отсутствие `openspec/changes/archive/2026-12-18-001-init`.
  - Выполнен `mv /srv/TeachLoom/openspec/changes/001-init /srv/TeachLoom/openspec/changes/archive/2026-12-18-001-init` (exit `0`, перенесены все 8 файлов включая `.openspec.yaml`).
  - `openspec list --specs` (exit `0`) → 10 main specs.
  - `openspec list --json` (exit `0`) → `001-init` отсутствует среди активных changes.
- **Версионирование, git и изоляция:** `HEAD` `8a0c22877dcf9208967a45884e6c0b7aa81e86cd`. Выпуск не запрошен; изменения в `docs/CHANGELOG.md` не вносились. Неразрешённые и невыполненные действия: git commit, bump версии, release commit, создание тега, смена ветки, `git push`. Параллельные изменения в репозитории (в том числе по `003`, `005-teacher-access-system`, `006-projects-access`) и защищённые `Makefile` не затрагивались.

## Planner

### Проход 1 — 2026-12-17

- **Изученные материалы:** `docs/tasks/001_init.md`, `docs/briefs/EXAMPLE.md`, `.agents/skills/project-pipeline/SKILL.md`, `.agents/skills/completion/SKILL.md`, `agents/router.md`, `docs/instructions/agents.md`, `openspec/config.yaml`, `docs/CHANGELOG.md`, `Makefile`, `services/backend/pyproject.toml`, `services/frontend/package.json`, `services/backend/Dockerfile`, `services/frontend/Dockerfile`, `services/backend/src/migration/versions/20261217_0001_initial.py`.
- **Созданные артефакты OpenSpec (`openspec/changes/001-init`, схема `spec-driven`):**
  - `openspec/changes/001-init/.openspec.yaml`
  - `openspec/changes/001-init/proposal.md` — мотивация, сводка изменений (включая `**BREAKING**` удаление `Scripter`-специфики и смену портов), 4 новые capability.
  - `openspec/changes/001-init/design.md` — контекст, цели/не-цели, ключевые решения (Python `3.15.3`, исключение Celery/Redis, `typescript@^6.0.3`, усиление валидации `CORS_ORIGINS`, сохранение volume `teachloom_db_data`, русский язык артефактов OpenSpec, расширение `Makefile` и системные библиотеки Playwright), риски и план миграции.
  - `openspec/changes/001-init/specs/backend-http-foundation/spec.md` — `GET /health`, единый безопасный формат ошибок `400`/`404`/`500` со строковым `detail`, исключение `422` в OpenAPI, политика CORS.
  - `openspec/changes/001-init/specs/database-migrations/spec.md` — начальная пустая ревизия `20261217_0001`, управление запуском и `SKIP_MIGRATIONS`, формирование `database_url`, валидация `SENTRY_DSN`.
  - `openspec/changes/001-init/specs/frontend-shell/spec.md` — CSR-оболочка `TeachLoom` (фиксированная шапка, без бокового меню, стартовая заглушка), чтение `NEXT_PUBLIC_API_BASE_URL`, безопасный разбор ошибок API и уведомления (`404` → `warning`, остальные → `error`).
  - `openspec/changes/001-init/specs/local-runtime-orchestration/spec.md` — порты (`8400`, `3400`, `3401`, `EXPOSE_DB_PORT`), сеть `teachloom_network`, цели корневого `Makefile`, правила `.gitignore` для `.env`/`.env.example`, Playwright E2E smoke.
  - `openspec/changes/001-init/tasks.md` — чеклист задач (группы 1–5, 17/17 пунктов отмечены `[x]`) и секция `Workflow follow-up`.
- **Ключевые решения:**
  - Доменные/поведенческие контракты вынесены в 4 delta specs; агентные правила не дублируются в OpenSpec и остаются в `.agents/skills/` и `AGENTS.md`.
  - Синхронизация delta specs в `openspec/specs/` и архивирование отложены до отдельной прямой команды пользователя.
- **Проверки OpenSpec (выполнены в текущем проходе `2026-12-17`):**
  - `openspec status --change 001-init` — **exit 0** (`Progress: 4/4 artifacts complete`: `proposal`, `specs`, `design`, `tasks`).
  - `openspec validate 001-init --strict --no-interactive` — **exit 0** (`Change '001-init' is valid`).
  - `openspec list --json` — **exit 0** (`001-init`, `completedTasks: 17`, `totalTasks: 17`, `status: "complete"`).
- **Риски и снятые вопросы:**
  - `teachloom_db_data` имеет label `com.docker.compose.project=scripter-infra` (Compose может выдавать предупреждение о принадлежности volume). При необходимости полностью чистого volume пользователь может удалить его вручную, обновить учётные данные в `.env` и выполнить `make infra && make be-migrate`.
  - `typescript@^6.0.3` удерживается до выхода версии `eslint-config-next`, совместимой с `typescript@7.x`.
  - Ветка Python `3.15.3` и образ `node:26-alpine` — свежие релизы; при добавлении новых пакетов требуется проверять совместимость через `uv sync --locked` / `npm ci`.
  - `tests/integration` и доменные эндпоинты отсутствуют на этапе скелета и будут добавляться в последующих продуктовых задачах.
- **Примечание по качеству спеков:** в `openspec/changes/001-init/specs/backend-http-foundation/spec.md` два сценария содержат по две пары `WHEN`/`THEN` («Клиентская или доменная ошибка и отсутствие сущности», «Переопределение CORS_ORIGINS через переменную окружения»). Строгая валидация `--strict` принимает их без ошибок и предупреждений; при последующих правках этого файла их можно при желании разбить на отдельные сценарии.

## Backend

### Проход 1 — 2026-12-17

- **Примечание о разделении источников:** сам код и инфраструктура были изменены в предыдущем шаге прямой реализации (до оформления брифа). Ниже отдельно указаны фактические метаданные/проверки, выполненные в текущем проходе, и результаты предыдущего шага (зафиксированные в `openspec/changes/001-init/tasks.md` и `docs/CHANGELOG.md`), которые в текущем проходе не перезапускались.

#### Зафиксированные версии зависимостей (прочитано из репозитория `2026-12-17`)
- **`services/backend/pyproject.toml`** (`teachloom-backend` `0.1.0`, `requires-python = "==3.15.3"`):
  - runtime: `alembic>=1.20.1`, `asyncpg>=0.32.0`, `fastapi>=0.167.0`, `pydantic-settings>=2.16.4`, `sentry-sdk>=3.1.0`, `sqlalchemy[asyncio]>=2.1.10`, `tzdata`, `uvicorn[standard]>=0.56.0`.
  - dev: `basedpyright>=1.40.2`, `flake8>=7.5.0`, `httpx2>=2.18.1`, `mypy>=2.4.1`, `pytest>=9.2.0`, `pytest-asyncio>=1.5.0`, `pytest-cov>=7.0.0`, `ruff>=0.17.7`.
  - миграции: единственная ревизия `services/backend/src/migration/versions/20261217_0001_initial.py`.
- **`services/frontend/package.json`** (`teachloom-frontend` `0.1.0`):
  - runtime: `@ant-design/icons@^6.3.4`, `@ant-design/nextjs-registry@^1.3.0`, `antd@^6.7.4`, `next@16.5.3`, `react@19.3.1`, `react-dom@19.3.1`, `zod@^4.6.7`.
  - dev: `@playwright/test@^1.66.0`, `@testing-library/dom@^10.4.2`, `@testing-library/jest-dom@^8.0.0`, `@testing-library/react@^16.3.3`, `@testing-library/user-event@^14.6.15`, `@types/node@^26.6.12`, `@types/react@^19`, `@types/react-dom@^19`, `@vitejs/plugin-react@^6.3.1`, `eslint@^10`, `eslint-config-next@16.5.3`, `jsdom@^31.3.0`, `msw@^3.0.11`, `typescript@^6.0.3`, `vite@^8.4.4`, `vitest@^5.1.2`.
- **Корневой `Makefile` (цели):** `build`, `build-nc`, `infra`, `be-build`, `be-build-nc`, `be-migrate`, `be`, `be-attach`, `fe-build`, `fe-build-nc`, `fe`, `fe-attach`, `fe-dev`, `test`, `lint`, `format`, `full-check`.
- **Скрипты `services/frontend/package.json`:** `dev` (`next dev -p 3401 -H 0.0.0.0`), `build`, `start` (`next start -p 3400 -H 0.0.0.0`), `lint`, `typecheck`, `test`, `test:watch`, `test:e2e`.
- **Обновлён `docs/CHANGELOG.md`:** запись добавлена в верхний раздел `## Не выпущено`, bump версии не выполнялся.

#### Проверки, выполненные в текущем проходе (`2026-12-17`)
- `docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'` — **exit 0** (`teachloom-backend-service` на `:8400` `healthy`, `teachloom-frontend-service` на `:3400`, `teachloom-db` на `:5473`).
- `docker network inspect teachloom_network --format '{{range .Containers}}{{.Name}} {{end}}'` — **exit 0** (`teachloom-backend-service`, `teachloom-db`, `teachloom-frontend-service`).
- `docker volume inspect teachloom_db_data --format '{{json .Labels}}'` — **exit 0** (подтверждён label `com.docker.compose.project=scripter-infra`).
- `git check-ignore -v .docker-compose/.env services/backend/.env .docker-compose/.env.example services/backend/.env.example services/frontend/.env.example` — **exit 0** (два `.env` игнорируются, три `.env.example` не игнорируются).
- `rg -i "scripter" /srv/TeachLoom --glob '!openspec/changes/001-init/**' --glob '!services/frontend/package-lock.json' --glob '!services/backend/uv.lock'` — **exit 0** (только 2 ожидаемых совпадения: `docs/CHANGELOG.md` и `docs/tasks/001_init.md`).
- HTTP smoke (обезличенный):
  - `GET http://127.0.0.1:8400/health` → **HTTP 200**, `{"status":"ok"}`.
  - `GET http://127.0.0.1:8400/nonexistent-smoke` → **HTTP 404**, `{"detail":"Ресурс не найден"}`.
  - `PUT http://127.0.0.1:8400/health` → **HTTP 400**, `{"detail":"Запрос не может быть выполнен"}`.
  - `GET http://127.0.0.1:3400/` → **HTTP 200**, содержит `<title>TeachLoom</title>` (также присутствует внутренний SVG `<title>No data</title>`).

#### Сведения из предыдущего шага прямой реализации (в текущем проходе не перезапускались)
По записям в `openspec/changes/001-init/tasks.md` на предыдущем шаге были выполнены:
- **Backend:** `make format`, `make lint`, `make test` (`35 passed`, coverage `96.09%`), `uv run basedpyright` (`0 errors, 0 warnings, 0 notes`), `make be-build && make be-migrate && make be`, проверка `alembic_version = 20261217_0001`.
- **Frontend:** `npm install` (без `--legacy-peer-deps`), `npm run lint`, `npm run typecheck`, `npm test` (`8 files, 31 passed`), `npm run build`, запуск `npm run dev` на `:3401` (HTTP 200, `<title>TeachLoom</title>`), `make fe-build && make fe`.
- **Playwright E2E:** `npx playwright install chromium`, `npx playwright install-deps chromium` (28 системных библиотек через `screen -r root`), `npm run test:e2e` (`2 passed`).

#### Что ещё не проверялось независимо
- Независимый перезапуск `make format`, `make lint`, `make test`, `uv run basedpyright`, frontend `lint`/`typecheck`/`test`/`build`/`test:e2e`, `npm run dev` на `:3401` и проверка `alembic_version` в БД остаются за `quality_gate`.

## Quality_gate

### Проход 1 — не выполнялся

- Независимая проверка `quality_gate` для `001-init` ещё не запускалась (задача выполнялась напрямую по просьбе пользователя до включения агентного пайплайна).
- **Решение:** ожидает решения пользователя (провести `quality_gate` или перейти к дальнейшим действиям).
- **Архивирование / синхронизация main specs / коммиты / релиз / закрытие:** не выполнялись (требуется отдельная прямая команда пользователя).
