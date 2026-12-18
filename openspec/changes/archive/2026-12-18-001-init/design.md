# Design

## Context

Мотивация и состав изменений описаны в `proposal.md`. Репозиторий стартует без коммитов в ветке `main` (`No commits yet`), с готовой внешней Docker-сетью `teachloom_network` и заранее созданным Docker volume `teachloom_db_data`. Работу по `docs/tasks/001_init.md` пользователь поручил выполнить напрямую до включения агентного пайплайна, так как сам пайплайн требовал очистки от артефактов `Scripter`.

## Goals / Non-Goals

**Goals:**
- Зафиксировать минимальный воспроизводимый скелет backend (Clean Architecture) и frontend (CSR-only Next.js App Router) без доменного кода `Scripter`.
- Обновить зависимости и зафиксировать актуальную стабильную версию Python (`3.15.3`).
- Обеспечить запуск и проверку обоих сервисов, БД и первой миграции из корневого `Makefile`, а также прохождение локального `npm run dev` и Playwright E2E.
- Сохранить и адаптировать правила агентного пайплайна, зафиксировав неявные архитектурные соглашения.

**Non-Goals:**
- Проектирование и реализация доменных функций TeachLoom (презентации, авторизация, права доступа, хранение файлов).
- Внедрение брокеров очередей (Celery/Redis) до появления реальной потребности.
- Пересоздание существующего Docker volume `teachloom_db_data` или изменение учётных данных пользователя PostgreSQL без явного запроса.
- Создание первого git-коммита, тега, выпуска версии, финальная синхронизация в `openspec/specs/` и архивирование change (требуют отдельных прямых команд пользователя).

## Decisions

### 1. Фиксация Python `3.15.3` и исключение Celery/Redis
- **Выбор:** Зафиксировать `requires-python = "==3.15.3"` в `services/backend/pyproject.toml`, `.python-version` и `python:3.15.3-slim` в `Dockerfile` (`uv==0.13.17`, запуск в Docker через `uv run --no-sync`). Удалить `celery[redis]` и `celery-types`, перенести `flake8` в группу `dev`, добавить `asyncio_default_fixture_loop_scope = "function"`.
- **Обоснование:** `3.15.3` — последняя стабильная версия Python на момент инициализации; все базовые зависимости успешно разрешились и собрались под `3.15.3`. Celery/Redis относились к выполнению скриптов `Scripter` и не входят в базовый скелет TeachLoom.
- **Альтернативы:** Остаться на `3.14` (противоречит требованию задачи зафиксировать последнюю версию Python) или оставить Celery в зависимостях «на будущее» (увеличивает поверхность поддержки без задачи).

### 2. Ограничение версии `typescript` для совместимости с `eslint-config-next`
- **Выбор:** Установить `typescript@^6.0.3` вместо `^7.x`, убрать `--legacy-peer-deps` из `services/frontend/Dockerfile` (`npm ci`).
- **Обоснование:** `eslint-config-next@16.5.3` объявляет `peerOptional typescript@">=4.8.4 <6.1.0"`. С `typescript@7.0.2` стандартный `npm install` падает с `ERESOLVE`. Версия `6.0.3` позволяет устанавливать и собирать зависимости чисто без `--legacy-peer-deps` и без уязвимостей.
- **Альтернативы:** Форсировать `typescript@7` через `--legacy-peer-deps` (скрывает конфликты и ломает предсказуемость линтинга/типизации).

### 3. Усиление валидации `CORS_ORIGINS` в backend
- **Выбор:** В `Settings.parse_cors_origins` распознавать JSON-строки, начинающиеся с `[` или `{` (ранее проверялась только `[`), отклоняя JSON-объекты с ошибкой валидации.
- **Обоснование:** Передача `{"not": "a list"}` раньше молча разбиралась как CSV-список из двух некорректных origin-строк. Явная проверка предотвращает скрытую ошибку конфигурации.

### 4. Сохранение существующего volume `teachloom_db_data`
- **Выбор:** Не удалять существующий Docker volume `teachloom_db_data` (созданный ранее под проектом `scripter-infra` с пустой БД `scripter` и ролью `scripter`); создать внутри него чистую БД `teachloom` и применить начальную миграцию `20261217_0001`.
- **Обоснование:** Избегаем необратимого удаления внешнего/существующего volume и изменения пароля роли в локальных `.env` без прямой команды.

### 5. Хранение спецификаций в OpenSpec на русском языке
- **Выбор:** Инициализировать `openspec` с `schema: spec-driven` и контекстом в `openspec/config.yaml`, предписывающим писать все артефакты на русском языке, сохраняя структурные заголовки и `SHALL`/`MUST` на английском. Разделить начальный baseline на 4 поведенческие capability: `backend-http-foundation`, `database-migrations`, `frontend-shell`, `local-runtime-orchestration`.
- **Обоснование:** Совместимость с `openspec validate --strict` и требование задачи `001_init.md` вести артефакты на русском. Инструментальные/агентные правила не дублируются в спецификациях, так как их канонический источник — `.agents/skills/` и `AGENTS.md`.

### 6. Корневой `Makefile` и системные библиотеки Playwright
- **Выбор:** Расширить корневой `Makefile` целями `be-migrate`, `fe-build`, `fe-build-nc`, `fe`, `fe-attach`, `fe-dev`, убрать `be-worker-restart`. Установить Chromium и 28 системных библиотек через `npx playwright install-deps chromium` в `screen -r root`.
- **Обоснование:** Задача требует запускать оба сервиса (backend `:8400`, frontend Docker `:3400`, dev `:3401`) и миграцию из корневого `Makefile` и проверить работу Playwright. Без `libnspr4.so` и сопутствующих пакетов Chromium не запускался на хосте.

## Risks / Trade-offs

- **Предупреждение Compose о label `teachloom_db_data`** (`created for project "scripter-infra"`) и оставшаяся пустая БД/роль `scripter` → При необходимости чистого старта пользователь может удалить volume `teachloom_db_data`, обновить учётные данные в `.env` и выполнить `make infra && make be-migrate`.
- **Прямое выполнение без независимого `quality_gate`** (в рамках первой задачи пайплайн был временно проигнорирован) → Оформить бриф `docs/briefs/001_init.md` и спеки, а перед завершением/архивированием при желании прогнать независимую проверку `quality_gate`.
- **Использование свежей ветки Python `3.15.3` и Node `26-alpine`** → Возможны редкие несовместимости сторонних пакетов при добавлении новых библиотек; при обновлении фиксировать совместимые версии в `pyproject.toml`/`package.json` и проверять через `uv sync --locked` / `npm ci`.
- **Отставание `typescript@6.0.3` от `7.x`** → Обновить до `7.x` после выхода совместимой версии `eslint-config-next`.
- **Отсутствие `tests/integration` и доменных эндпоинтов** → Изолированные unit-тесты покрывают 96.09% `src` (выше порога 90%); интеграционные тесты с БД добавляются вместе с первыми доменными задачами с маркером `@pytest.mark.infrastructure`.

## Migration Plan

1. Убедиться в наличии `.docker-compose/.env` и `services/backend/.env` с совпадающими `POSTGRES_USER`/`POSTGRES_PASSWORD` и `POSTGRES_DB=teachloom`.
2. При необходимости создать сеть: `docker network inspect teachloom_network >/dev/null 2>&1 || docker network create teachloom_network`.
3. Выполнить `make infra && make build && make be-migrate && make be && make fe`.
4. Откат начальной миграции при необходимости: `alembic -c alembic.ini downgrade base` (миграция `20261217_0001` пустая).
