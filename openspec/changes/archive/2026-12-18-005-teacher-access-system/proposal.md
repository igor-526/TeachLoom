# Proposal

## Why

Сейчас в TeachLoom отсутствует система разграничения доступа: любой пользователь с сетевым доступом к backend API или веб-интерфейсу может открывать проекты преподавателя без аутентификации. Перед публикацией и дальнейшим развитием системы (включая будущие доступы для учеников) необходимо реализовать первый этап — простую и безопасную авторизацию единственного преподавателя по паролю, сохранив возможность полностью отключать защиту при локальном развёртывании.

## What Changes

- **Backend (авторизация преподавателя)**:
  - Добавить конфигурацию `AuthSettings` в `services/backend/src/settings.py` с переменной `TEACHER_PASSWORD_HASH` (хеш пароля в формате `pbkdf2-sha256`, совместимом с `passlib` из референсного проекта `EqSiteCMS_WSL`). Отсутствие переменной или пустое/пробельное значение полностью отключает парольную защиту — доступ выдаётся вне зависимости от наличия токенов.
  - Добавить эндпоинты `GET /auth/status`, `POST /auth/login` (только пароль без логина), `POST /auth/refresh` (ротация пары токенов по `refresh_token` cookie) и `POST /auth/logout` (очистка cookie).
  - Использовать stateless JWT (`HS256`, `PyJWT`) в `HttpOnly` cookie `access_token` и `refresh_token` (без таблиц БД, миграций и Redis).
  - Реализовать FastAPI-зависимость `require_teacher_access` и подключить её ко всем защищённым бизнес-маршрутам (на текущем этапе — `GET /projects` и `GET /projects/{project_name}`), оставив публичными `/health`, `/auth/*`, `/docs`, `/redoc`, `/openapi.json` и CORS preflight `OPTIONS`.
  - **BREAKING (при включённой защите)**: расширить HTTP-контракт ошибок backend кодом `401` (`{"detail": "<строка>"}`, без `422` и traceback при любом `DEBUG`); защищённые маршруты `/projects` и `/projects/{project_name}` при заданном `TEACHER_PASSWORD_HASH` без валидного `access_token` возвращают `401`. При отключённой защите обратная совместимость сохраняется полностью.
  - Включить `allow_credentials=True` в `CORSMiddleware` и запретить wildcard `*` в `CORS_ORIGINS`.
  - Описать новые переменные (включая предупреждение об экранировании `$` через одинарные кавычки) в `services/backend/.env.example` без добавления секции `environment:` в `.docker-compose/docker-compose.backend.yml`.
  - Добавить в корневой `Makefile` (по прямой просьбе пользователя, без изменения `services/backend/Makefile`) `.PHONY`-цель `be-hash-password`, которая интерактивно запрашивает пароль без отображения (`getpass`, без аргументов CLI), отклоняет пустой пароль и выводит `TEACHER_PASSWORD_HASH='$pbkdf2-sha256$...'` в одинарных кавычках через `uv run --directory $(SERVICES_DIR)/backend --no-sync`.
- **Frontend (CSR-авторизация, реализуется после Этапа A — backend; `004_frontend` завершена и закоммичена в `8a0c228`)**:
  - Включить `credentials: "include"` в `apiFetch` и добавить single-flight авто-refresh (`POST /auth/refresh`) с однократным повтором исходного запроса при ответе `401`.
  - Добавить фичу `src/features/auth/{app,ui,hooks,services}` с Zod-валидацией (`satisfies z.ZodType<Dto>`), контекстом состояния авторизации и маршрутом `/login` (`src/app/login/page.tsx`) со страницей входа на Ant Design (только поле пароля, без логина, без Tailwind, без `MainScreenLayout`).
  - Добавить `AuthGate` в корневую оболочку: при старте запрашивает `GET /auth/status`; при отключённой защите сразу открывает рабочий интерфейс без кнопки выхода; при включённой и неаутентифицированной сессии выполняет однократную попытку silent refresh и при неудаче перенаправляет на `/login`.
  - Добавить кнопку выхода (`IconButton` с tooltip «Выйти») в зарезервированный слот `.main-screen__actions-slot` шапки `MainScreenLayout` только при включённой защите и активной сессии.
- **Документация и тесты**:
  - Обновить `docs/instructions/makefile.md` (описание цели `make be-hash-password`), `docs/instructions/backend.md` (описание HTTP `401`, переменных авторизации и использования `make be-hash-password`), `docs/instructions/frontend.md` (поведение `/login` и cookies) и `docs/CHANGELOG.md` (в секции «Не выпущено»).
  - Покрыть backend изолированными unit/in-process тестами (coverage `>=90%`) и frontend — unit-тестами Vitest/RTL и Playwright E2E.

## Capabilities

### New Capabilities

- `teacher-auth-backend`: конфигурация парольной защиты преподавателя через `.env` (с режимом полного отключения), stateless JWT-сессии в `HttpOnly` cookie (`access_token`, `refresh_token`), маршруты `/auth/*`, защита бизнес-эндпоинтов через DI-зависимость, расширение контракта ошибок кодом `401`, CORS с поддержкой credentials и интерактивная цель `make be-hash-password` в корневом `Makefile` для генерации хеша.
- `teacher-auth-frontend`: CSR-проверка статуса авторизации при открытии приложения, single-flight авто-refresh с повтором запроса при `401` в HTTP-клиенте, страница входа `/login` только по паролю (Ant Design, без Tailwind), скрытие экрана входа и кнопки выхода при отключённой защите, а также выход из сессии.

### Modified Capabilities

- `projects-read`: добавление защиты маршрутов `GET /projects` и `GET /projects/{project_name}` через `require_teacher_access` (при включённой авторизации) и добавление ответа `401` (`{"detail": "<строка>"}`) в документируемый OpenAPI-контракт обоих маршрутов.

## Impact

- **Backend**: `services/backend/pyproject.toml`, `services/backend/uv.lock` (зависимость `pyjwt`), `services/backend/.env.example`, `services/backend/src/settings.py`, `services/backend/src/main.py`, `services/backend/src/core/exceptions/`, `services/backend/src/core/protocols/utils/`, `services/backend/src/core/schemas/api/`, `services/backend/src/core/schemas/projections/`, `services/backend/src/core/services/`, `services/backend/src/utils/security.py`, `services/backend/src/depends/`, `services/backend/src/api/auth.py`, `services/backend/src/api/projects.py`, `services/backend/tests/**`, а также корневой `Makefile` (только добавление цели `be-hash-password` по прямой просьбе пользователя). Таблицы БД и миграции Alembic не добавляются; `.docker-compose/docker-compose.backend.yml` и `services/backend/Makefile` не изменяются.
- **Frontend**: `services/frontend/src/types/api/`, `services/frontend/src/api/`, `services/frontend/src/lib/`, `services/frontend/src/features/auth/{app,ui,hooks,services}/`, `services/frontend/src/app/layout.tsx`, `services/frontend/src/app/MainScreenLayout.tsx`, `services/frontend/src/app/login/page.tsx`, связанные тесты и `services/frontend/e2e/smoke.spec.ts`. Задача `004_frontend` завершена и закоммичена (`8a0c228`); изменения frontend выполняются после Этапа A (backend) для проверки E2E против живого backend.
- **Документация**: `docs/instructions/makefile.md`, `docs/instructions/backend.md`, `docs/instructions/frontend.md`, `docs/CHANGELOG.md` (секция «Не выпущено»).
