# Tasks

## 1. OpenSpec и агентный пайплайн

- [x] 1.1 Установить `@fission-ai/openspec` (`2.4.1`) и инициализировать `openspec/` со схемой `spec-driven` и русским языком артефактов в `openspec/config.yaml`; проверить `openspec list` (exit 0).
- [x] 1.2 Удалить Scripter-специфичные инструкции (`docs/instructions/api-{get-script,list-scripts,run-history,run-script,schedules,script-result}.md`, `docs/instructions/scripts.md`, старый `docs/briefs/001_init.md`).
- [x] 1.3 Очистить и актуализировать `AGENTS.md`, `agents/{planner,backend,quality_gate}.md`, `.agents/skills/*/SKILL.md`, `.claude/skills/*/SKILL.md`, `.cursor/rules/project.mdc`, `docs/instructions/{backend,frontend,makefile,api-health,smoke}.md`, `docs/CHANGELOG.md`, `README.md`; зафиксировать архитектурные правила и проверить отсутствие остаточных ссылок через `rg`.

## 2. Backend скелет и зависимости

- [x] 2.1 Удалить доменные модули, старые тесты, миграции `Scripter`, Celery/Redis, `.coverage` и `uv.lock`; сохранить чистый скелет Clean Architecture (`main.py`, `settings.py`, `core/*`, `models`, `repositories/abstract_repository.py`, `depends/*`, `utils/*`, `migration/env.py`).
- [x] 2.2 Зафиксировать Python `3.15.3` (`.python-version`, `pyproject.toml`, `Dockerfile` на `python:3.15.3-slim`, `uv==0.13.17`), обновить зависимости через `uv sync --upgrade`, перенести `flake8` в `dev`, добавить `asyncio_default_fixture_loop_scope = "function"`, усилить валидацию `CORS_ORIGINS` и обновить метафайлы (`.env.example`, `.env`, `.gitignore`).
- [x] 2.3 Создать начальную пустую миграцию `20261217_0001_initial.py` и обновить базовые unit/API/архитектурные тесты.
- [x] 2.4 Проверить backend: `make format`, `make lint`, `make test` (35 passed, coverage 96.09%), `uv run basedpyright` (0 errors, 0 warnings, 0 notes).

## 3. Frontend скелет и зависимости

- [x] 3.1 Удалить `src/features/scripts-table`, `src/types/scripts`, `e2e/scripts-table.spec.ts`, дефолтные `public/*.svg`, `package-lock.json`, `test-results`, `tsconfig.tsbuildinfo`, `next-env.d.ts`; добавить `public/.gitkeep` и `src/features/.gitkeep`.
- [x] 3.2 Обновить оболочку (`layout.tsx`, `MainScreenLayout.tsx`, `page.tsx`), `src/lib/config.ts`, `playwright.config.ts`, `package.json` (`teachloom-frontend`, порты `3400`/`3401`), `Dockerfile` (`node:26-alpine`, `npm ci`), `.env.example`, `.gitignore` (`!.env.example`), unit-тесты и добавить `e2e/smoke.spec.ts`.
- [x] 3.3 Обновить зависимости (`next@16.5.3`, `eslint-config-next@16.5.3`, `@types/node@^26.6.12`, `msw@^3.0.11`, `vite@^8.4.4`, `typescript@^6.0.3`), установить через `npm install` без `--legacy-peer-deps`.
- [x] 3.4 Проверить frontend: `npm run lint`, `npm run typecheck`, `npm test` (8 files, 31 passed), `npm run build` и локальный запуск `npm run dev` на `:3401` (HTTP 200, `<title>TeachLoom</title>`).

## 4. Оркестрация, миграция и Playwright E2E

- [x] 4.1 Обновить `.docker-compose/docker-compose.{backend,frontend}.yml`, `.docker-compose/.env.example`, `.docker-compose/.env`, `.gitignore` и корневой `Makefile` (убраны неиспользуемые цели и `be-worker-restart`, добавлены `be-migrate`, `fe-build`, `fe-build-nc`, `fe`, `fe-attach`, `fe-dev`).
- [x] 4.2 Поднять PostgreSQL (`make infra`), создать чистую БД `teachloom` в существующем volume `teachloom_db_data`, собрать и запустить backend (`make be-build && make be-migrate && make be`), проверить `alembic_version = 20261217_0001` и HTTP smoke (`:8400` → 200/404/400, статус `healthy`).
- [x] 4.3 Собрать и запустить frontend (`make fe-build && make fe`), проверить HTTP 200 на `:3400` с `<title>TeachLoom</title>`.
- [x] 4.4 Установить Chromium и системные библиотеки (`npx playwright install chromium`, `npx playwright install-deps chromium` через `screen -r root`) и прогнать `npm run test:e2e` (2 passed).

## 5. Документирование change и брифа

- [x] 5.1 Оформить OpenSpec change `openspec/changes/001-init` (`proposal.md`, `design.md`, 4 delta specs, `tasks.md`) и провалидировать через `openspec validate 001-init --strict`.
- [x] 5.2 Заполнить бриф `docs/briefs/001_init.md` по шаблону `docs/briefs/EXAMPLE.md` (с контрольными суммами, фактическими командами, результатами проверок и замечанием по `teachloom_db_data`).

## Workflow follow-up

- При необходимости выполнить независимую проверку `quality_gate` (реализация была выполнена напрямую по просьбе пользователя до включения пайплайна).
- По отдельной прямой команде пользователя выполнить финальную синхронизацию delta specs в `openspec/specs/` (`openspec-sync-specs`), архивирование `openspec/changes/001-init` (`openspec-archive-change`) и создание первого git-коммита.
