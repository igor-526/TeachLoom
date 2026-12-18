# Proposal

## Why

Репозиторий TeachLoom (личный сервис помощи преподавателю английского и китайского языков) создан на основе шаблона проекта `Scripter` и содержал его бизнес-код, устаревшие зависимости, старые порты и неактуальную агентную документацию. Перед началом разработки продуктовых функций (открытие и менеджмент веб-презентаций на основе доступов) необходимо очистить оба сервиса до чистого архитектурного скелета, настроить OpenSpec на русском языке и привести проект в воспроизводимо запускаемое состояние.

## What Changes

- Установлен и инициализирован OpenSpec (`@fission-ai/openspec` `2.4.1`, схема `spec-driven`) с генерацией всех артефактов на русском языке при сохранении структурных заголовков и ключевых слов `SHALL`/`MUST` на английском.
- Очищены и актуализированы агентный пайплайн, skills, адаптеры и документация (`AGENTS.md`, `agents/*`, `.agents/skills/*`, `.claude/skills/*`, `.cursor/rules/project.mdc`, `docs/instructions/*`, `docs/CHANGELOG.md`, `README.md`) от упоминаний `Scripter`, Celery/Redis, расписаний и старых портов (`8010`/`3300`/`3301`).
- Удалён весь бизнес-код `Scripter` из `services/backend` (`scripts`, `runs`, `schedules`, `tasks`, `dispatchers`, `celery_app`, `script_loader`, старые миграции и тесты); оставлен чистый скелет Clean Architecture, зафиксирован Python `3.15.3`, обновлены зависимости (`uv.lock`), удалены Celery/Redis, настроена начальная миграция Alembic `20261217_0001`.
- Удалён весь бизнес-код `Scripter` из `services/frontend` (`src/features/scripts-table`, `src/types/scripts`, старые E2E-тесты и дефолтные SVG); оставлен чистый скелет Next.js App Router (CSR-only) + Ant Design с базовой оболочкой `TeachLoom`, обновлены зависимости (`package-lock.json`), добавлен базовый Playwright E2E smoke-тест.
- Обновлены метафайлы, шаблоны окружения (`.env.example`), Dockerfiles, `.docker-compose/*.yml` и корневой `Makefile` под единые порты (`8400` для backend, `3400` для frontend Docker, `3401` для `npm run dev`) и общую Docker-сеть `teachloom_network`.
- Установлен Chromium и системные библиотеки для Playwright E2E-тестирования.
- **BREAKING**: Удалены все прежние маршруты, таблицы БД, очереди Celery/Redis, UI-экраны и конфигурационные переменные проекта `Scripter`; изменены опубликованные порты и идентификаторы сервисов/пакетов (`teachloom-backend`, `teachloom-frontend`, `teachloom_network`).

## Capabilities

### New Capabilities

- `backend-http-foundation`: Базовый HTTP-контракт backend API — проверка доступности `GET /health`, единый формат обработанных ошибок `400`/`404`/`500` без утечки внутренних деталей, очистка `422` в OpenAPI и политика CORS.
- `database-migrations`: Инициализация схемы PostgreSQL и управление миграциями Alembic — начальная пустая ревизия, запуск и пропуск миграций через `SKIP_MIGRATIONS`, формирование `database_url` и валидация критичных настроек приложения.
- `frontend-shell`: Базовая CSR-оболочка веб-интерфейса TeachLoom — корневой layout с заголовком и без бокового меню, стартовая страница, чтение `NEXT_PUBLIC_API_BASE_URL` и безопасная обработка ошибок API с уведомлениями.
- `local-runtime-orchestration`: Локальная сборка, запуск и проверка окружения — порты сервисов, команды корневого `Makefile`, контейнеры в сети `teachloom_network` и базовый Playwright E2E smoke-прогон.

### Modified Capabilities

<!-- Существующие main specs отсутствуют; change формирует начальный baseline. -->

## Impact

- Backend: `services/backend/` (`pyproject.toml`, `.python-version`, `uv.lock`, `Dockerfile`, `.env.example`, `.gitignore`, `src/**`, `tests/**`).
- Frontend: `services/frontend/` (`package.json`, `package-lock.json`, `Dockerfile`, `.env.example`, `.gitignore`, `playwright.config.ts`, `src/**`, `e2e/smoke.spec.ts`, `public/.gitkeep`).
- Инфраструктура и сборка: `Makefile`, `.docker-compose/docker-compose.{backend,frontend}.yml`, `.docker-compose/.env.example`, `.gitignore`, локальные `.docker-compose/.env` и `services/backend/.env` (не отслеживаются git).
- Документация, OpenSpec и агентный пайплайн: `openspec/config.yaml`, `AGENTS.md`, `agents/*.md`, `.agents/skills/*/SKILL.md`, `.claude/skills/*/SKILL.md`, `.cursor/rules/project.mdc`, `docs/instructions/*.md`, `docs/CHANGELOG.md`, `README.md`.
- Зависимости и рантайм: Python `3.15.3`, `uv` `0.13.17`, `node:26-alpine`, `next` `16.5.3`, `typescript` `6.0.3`, `@fission-ai/openspec` `2.4.1`, Playwright Chromium и 28 системных пакетов Ubuntu.
