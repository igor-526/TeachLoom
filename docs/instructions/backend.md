# Backend TeachLoom

FastAPI API на Python 3.15.3 с Clean Architecture, SQLAlchemy Core (asyncpg),
Alembic и Pydantic v2. Менеджер зависимостей — `uv`.

## Настройки и запуск

1. Создайте `.docker-compose/.env` по шаблону `.docker-compose/.env.example`.
2. Создайте `services/backend/.env` по шаблону `services/backend/.env.example`.
   Учётные данные PostgreSQL должны совпадать с `.docker-compose/.env`.
3. Убедитесь, что внешняя сеть Docker `teachloom_network` существует:

```sh
docker network inspect teachloom_network >/dev/null 2>&1 || docker network create teachloom_network
```

4. Запуск из корня репозитория:

```sh
make infra
make be-build
make be-migrate
make be
```

Backend доступен на `http://127.0.0.1:8400` (внутри контейнера порт `8000`).

### Запуск и проверки на хосте

Нужны Python `3.15.3` (фиксирован в `services/backend/.python-version` и
`pyproject.toml`) и `uv`.

```sh
cd services/backend
uv sync --locked
```

Команды проверки из корня репозитория:

```sh
make format   # ruff check --fix, ruff format, check-format-excludes.sh
make lint     # mypy src tests, flake8 src tests
make test     # pytest -m "not infrastructure" (coverage >= 90%)
```

Дополнительная проверка типов (из `services/backend`):

```sh
uv run basedpyright
```

Инфраструктурные тесты (требуют живой БД/окружения):

```sh
make -C services/backend test-infra
```

## Миграции Alembic

Конфигурация: `services/backend/src/alembic.ini`, окружение:
`services/backend/src/migration/env.py`, файлы миграций:
`services/backend/src/migration/versions/`.

- Применить в контейнере: `make be-migrate`
- Создать новую миграцию на хосте (из `services/backend/src`):
  `uv run alembic -c alembic.ini revision -m "описание"`
- Пропустить автомиграции при старте: `SKIP_MIGRATIONS=true` в `services/backend/.env`.

## HTTP-контракт

- Успешные ответы: `200` / `202` без внешней обёртки.
- Изменяющие методы: только `POST` и `DELETE` (`PUT`/`PATCH` не используются).
- Идентификаторы в путях: UUID.
- Обработанные ошибки (`400`, `404`, `500`): JSON `{"detail": "<строка>"}`,
  без `422` в OpenAPI и без traceback при любом `DEBUG`.
- `GET /health` → `200 {"status": "ok"}` (см. [api-health.md](api-health.md)).
- CORS по умолчанию разрешает `http://localhost:3400`, `http://127.0.0.1:3400`,
  `http://localhost:3401`, `http://127.0.0.1:3401`. Переопределяется через
  `CORS_ORIGINS` (список через запятую или JSON-массив).
