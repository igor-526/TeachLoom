# TeachLoom

Личный проект помощи преподавателю английского и китайского языков.
Первая запланированная функция — отображение и менеджмент веб-презентаций
на основе доступов.

## Архитектура

- `services/backend` — FastAPI (Python `3.15.3`, `uv`), Clean Architecture:
  - `src/api` — тонкие HTTP-маршруты (только `GET`/`POST`/`DELETE`, пути по UUID;
    для файлового ресурса `/projects` — по полному имени каталога);
  - `src/core` — сущности (`entities`), исключения (`exceptions`), протоколы
    репозиториев и утилит (`protocols`), схемы (`schemas/api`, `schemas/projections`),
    доменные сервисы (`services`);
  - `src/models` — таблицы SQLAlchemy Core на общем `utils.basemodel.metadata`;
  - `src/repositories` — реализации репозиториев на базе `AbstractRepository`;
  - `src/depends` — фабрики DI (единая `AsyncSession` на HTTP-запрос);
  - `src/migration` — миграции Alembic (PostgreSQL 17).
- `services/frontend` — Next.js App Router (CSR-only, Node 26), React 19,
  TypeScript, Ant Design, Zod, FullCalendar 7 (расписание), Vitest, Playwright.
- `services/mcp-service` — инструменты TeachLoom для MCP-клиентов через
  Streamable HTTP. Инструмент `whoami` подтверждает доступ преподавателя.
- `openspec` — действующие спецификации (`openspec/specs/`) и изменения OpenSpec (`openspec/changes/`, все артефакты на русском языке).

Обработанные HTTP-ошибки `400`/`404`/`500` содержат только строковый `detail`
без traceback при любом `DEBUG`.

## Порты

| Сервис | Порт на хосте | Примечание |
|---|---|---|
| Backend API | `8400` | Docker (`8400:8000`) |
| Frontend (Docker) | `3400` | Production standalone-сборка |
| Frontend (dev) | `3401` | `npm run dev` / `make fe-dev` |
| PostgreSQL | `EXPOSE_DB_PORT` | Задаётся в `.docker-compose/.env` (по умолчанию `5473`) |

## Быстрый старт

1. Скопируйте шаблоны окружения и заполните учётные данные (одинаковые для БД
   в обоих файлах):
   - `.docker-compose/.env.example` → `.docker-compose/.env`
   - `services/backend/.env.example` → `services/backend/.env`
     (при необходимости задайте абсолютный `PROJECTS_PATH`, по умолчанию `/srv/PresentationMaster/output`;
     каталог должен существовать на хосте и монтируется в `backend-service` только для чтения;
     при переопределении запускайте Compose через `make be` или `--env-file services/backend/.env`)
   - `services/frontend/.env.example` → `services/frontend/.env.local` (для `npm run dev`)
2. Создайте внешнюю Docker-сеть (если ещё не создана) и запустите сервисы:

```sh
docker network inspect teachloom_network >/dev/null 2>&1 || docker network create teachloom_network
make infra
make build
make be-migrate
make be
make fe
```

## Проверки

- Backend: `make format`, `make lint`, `make test` (coverage >= 90%),
  `cd services/backend && uv run basedpyright`.
- Frontend: `cd services/frontend && npm run lint && npm run typecheck && npm test && npm run build`.
- E2E (Playwright): `cd services/frontend && npm run test:e2e`.

## Документация

- [Backend](docs/instructions/backend.md)
- [MCP](docs/instructions/mcp.md)
- [Frontend](docs/instructions/frontend.md)
- [Makefile](docs/instructions/makefile.md)
- [GET /health](docs/instructions/api-health.md)
- Чтение проектов (`/projects`, `PROJECTS_PATH`) — см. [инструкцию backend](docs/instructions/backend.md#чтение-проектов-projects_path)
- Расписание (`013_calendar`): воркспейсы, занятия недели и штатное сидирование — [backend](docs/instructions/backend.md#расписание-013_calendar). На [экране `/schedule`](docs/instructions/frontend.md#расписание-013_calendar) воркспейс создаётся из списка, занятие — через «+» справа от даты. Поиск общий для учеников и групп, окончание через час можно изменить. Удаление — через меню ПКМ с подтверждением.
- Шаблоны расписания (`014_calendar_templates`) описаны в инструкциях [backend](docs/instructions/backend.md#шаблоны-расписания-014_calendar_templates) и [frontend](docs/instructions/frontend.md#шаблоны-расписания-014_calendar_templates). Экран `/schedule/templates` открывается кнопкой «Шаблоны» на `/schedule`, поддерживает циклы из 1..52 недель с добавлением, дублированием, обменом, очисткой и удалением недель и применяет шаблон к выбранному воркспейсу с пропуском занятых недель целиком.
- [Статусы занятий](docs/instructions/frontend.md#статусы-занятий-в-календаре-015_calendar_statuses) создаются и упорядочиваются в «Настройках» и назначаются через меню правой кнопки в расписании. Карточка занятия окрашивается цветом статуса и показывает его плашкой, занятия без статуса выделены серым. Общий справочник в пользовательских настройках (`user_settings`, API `/user-settings`) и его начальное заполнение описаны в [инструкции backend](docs/instructions/backend.md#статусы-занятий-в-календаре-015_calendar_statuses).
- Кнопка «+» и клик по занятию открывают правую панель расписания. В ней можно сохранить статус и многострочный комментарий до 2047 символов. На карточке виден фрагмент, при наведении — полный текст. [Подробности занятия](docs/instructions/frontend.md#подробности-занятия-016_calendar_event_drawer).
- [Smoke-проверка](docs/instructions/smoke.md)
- [Деплой и CI/CD](docs/instructions/deploy.md)
- Инфраструктура сервера и CI/CD проектов — локально в `.infra/docs/` (каталог исключён из git через `.gitignore`; без приватных ключей, токенов и паролей)
- [Агентный процесс](docs/instructions/agents.md) и [AGENTS.md](AGENTS.md)
- [Changelog](docs/CHANGELOG.md)
