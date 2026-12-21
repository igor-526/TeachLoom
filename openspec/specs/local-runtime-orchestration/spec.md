# local-runtime-orchestration Specification

## Purpose

Определяет контракт локальной сборки, запуска и базовой проверки окружения TeachLoom: закреплённые порты сервисов, цели корневого Makefile, сетевую топологию Docker Compose и проверку через Playwright E2E.

## Requirements

### Requirement: Закреплённые порты и сеть сервисов
Окружение локального запуска SHALL публиковать backend API на порту `8400`, frontend в Docker-контейнере на порту `3400`, локальный dev-сервер frontend на порту `3401` и PostgreSQL на порту `EXPOSE_DB_PORT`, объединяя контейнеры в существующую внешнюю Docker-сеть `teachloom_network`.

#### Scenario: Запуск контейнеров проекта
- **WHEN** запущены проекты `teachloom-infra`, `teachloom-backend` и `teachloom-frontend`
- **THEN** `teachloom-backend-service` доступен на `127.0.0.1:8400` и проходит healthcheck `/health`
- **AND** `teachloom-frontend-service` доступен на `127.0.0.1:3400` и отвечает HTTP `200` с `<title>TeachLoom</title>`
- **AND** все три контейнера подключены к сети `teachloom_network`

#### Scenario: Запуск frontend в режиме разработки
- **WHEN** выполняется `npm run dev` в `services/frontend` или `make fe-dev` из корня репозитория
- **THEN** dev-сервер запускается на порту `3401` и отвечает HTTP `200` на запрос `/` с `<title>TeachLoom</title>`

### Requirement: Управление жизненным циклом из корневого Makefile
Корневой `Makefile` SHALL предоставлять единые команды для запуска инфраструктуры, сборки, миграций, запуска сервисов и проверок backend: `infra`, `build`, `build-nc`, `be-build`, `be-build-nc`, `be-migrate`, `be`, `be-attach`, `fe-build`, `fe-build-nc`, `fe`, `fe-attach`, `fe-dev`, `format`, `lint`, `test` и `full-check`.

#### Scenario: Сборка и запуск backend и миграций
- **WHEN** разработчик последовательно выполняет `make infra`, `make be-build`, `make be-migrate`, `make be`
- **THEN** запускается PostgreSQL, собирается образ backend с зависимостями из `uv.lock`, применяется миграция `head` и стартует `teachloom-backend-service`

#### Scenario: Выполнение проверок качества backend
- **WHEN** разработчик выполняет `make format`, `make lint` и `make test`
- **THEN** последовательно выполняются форматирование и проверка исключений (`ruff` + `check-format-excludes.sh`), статический анализ (`mypy` и `flake8`) и изолированные unit-тесты (`pytest` с порогом покрытия не ниже `90%`)

### Requirement: Изоляция секретов окружения в git
Реальные файлы окружения `.env` MUST оставаться в `.gitignore`, тогда как шаблоны `.env.example` (включая `.docker-compose/.env.example`, `services/backend/.env.example` и `services/frontend/.env.example`) SHALL отслеживаться git.

#### Scenario: Проверка правил git ignore
- **WHEN** выполняется проверка игнорирования для `.docker-compose/.env`, `services/backend/.env` и всех трёх `.env.example`
- **THEN** оба `.env` игнорируются, а все три `.env.example` доступны для отслеживания в git

### Requirement: Проверка живого окружения через Playwright E2E
Проект SHALL обеспечивать запуск Playwright E2E-тестов в Chromium против живых контейнеров frontend (`:3400`) и backend (`:8400`) командой `npm run test:e2e` в `services/frontend` с возможностью переопределения адресов через `PLAYWRIGHT_BASE_URL` и `PLAYWRIGHT_API_URL`.

#### Scenario: Успешный smoke-прогон Playwright
- **WHEN** при запущенных `teachloom-frontend-service` и `teachloom-backend-service` выполняется `npm run test:e2e`
- **THEN** проходят оба базовых теста: открытие `/` с заголовком `TeachLoom` без `pageerror` и ответ `200 {"status": "ok"}` от `GET /health`

### Requirement: Отсутствие секретов в выводе упавшего E2E

Playwright E2E в `services/frontend` SHALL при падении теста заменять значения секретов (пароль преподавателя, cookie авторизации и ссылок доступа, токены, заголовки `cookie`/`set-cookie`/`authorization`) на `<redacted>` в выводе репортера и во всех файлах `services/frontend/test-results/**`, включая `error-context.md`. Метод, URL, статус ответа и строка теста MUST сохраняться, ожидания и шаги проверок MUST NOT меняться.

#### Scenario: Ошибка API-запроса после входа преподавателя
- **WHEN** после входа через фикстуру `request` запрос к API завершается ошибкой или ожидает ответа до тайм-аута теста
- **THEN** вывод и `error-context.md` содержат call log с методом и URL, а значения заголовков `cookie`/`set-cookie` и cookie `access_token`, `refresh_token`, `tl_teacher_session`, `tl_project_access`, `tl_session` заменены на `<redacted>`

#### Scenario: Падение после ввода пароля
- **WHEN** тест падает на странице входа после ввода пароля либо ошибкой самого ввода пароля
- **THEN** значения пароля нет в сообщении об ошибке, в разделах `# Error details` и `# Page snapshot` файла `error-context.md` и в выводе репортера

#### Scenario: Упавший матчер после ввода пароля
- **WHEN** после ввода пароля через `fillSecret` падает матчер страницы или локатора (например, `expect(page).toHaveURL(...)` при неуспешном входе) и Playwright прикладывает к ошибке снимок страницы в момент падения
- **THEN** в yaml-снимке раздела `# Error details` файла `error-context.md` значение поля «Пароль» заменено на `<redacted>`, остальные узлы снимка, сообщение матчера и ссылка на строку теста сохраняются, а в выводе репортера значения пароля нет

#### Scenario: Проверка маскирования без живого окружения
- **WHEN** Vitest-тест маскирования и одноразовый probe с локальным HTTP-сервером выполняются на фиктивных значениях секретов
- **THEN** фиктивные значения не найдены ни в выводе, ни в каталоге результатов probe ни в одном сценарии, включая упавший матчер после ввода пароля, а контрольный прогон без маскирования находит их в каждом сценарии

### Requirement: E2E без немаскируемых артефактов

Конфигурация Playwright в `services/frontend` MUST NOT записывать trace, видео и скриншоты, потому что их содержимое (сеть, тела запросов, значения полей) не маскируется.

#### Scenario: Повтор упавшего теста
- **WHEN** выполняется `npm run test:e2e`, в том числе с повтором упавшего теста при `CI`
- **THEN** в `services/frontend/test-results/**` нет `trace.zip`, видео и скриншотов
