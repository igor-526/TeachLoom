# Оба Makefile: реальные команды

Запрещено менять оба Makefile без прямой просьбы пользователя. Запуск — из
корня репозитория, кроме явно указанных команд `make -C services/backend ...`.

## Корневой Makefile

| Команда | Что выполняет |
|---|---|
| `make` / `make build` | Сборка образов backend и frontend (`be-build fe-build`) |
| `make build-nc` | Сборка образов backend и frontend без кеша (`be-build-nc fe-build-nc`) |
| `make infra` | Запуск инфраструктуры (`teachloom-infra`: PostgreSQL 17) в фоне |
| `make be-build` | Сборка Docker-образа backend |
| `make be-build-nc` | Сборка Docker-образа backend без кеша |
| `make be-migrate` | Запуск одноразового контейнера `backend-migration` (`alembic upgrade head`) |
| `make be` | Запуск `backend-service` в фоне (порт `8400`) |
| `make be-attach` | Запуск `backend-service` с присоединённым выводом |
| `make be-hash-password` | Интерактивная генерация `TEACHER_PASSWORD_HASH='$pbkdf2-sha256$...'` (без отображения пароля) |
| `make fe-build` | Сборка Docker-образа frontend |
| `make fe-build-nc` | Сборка Docker-образа frontend без кеша |
| `make fe` | Запуск `frontend-service` в фоне (порт `3400`) |
| `make fe-attach` | Запуск `frontend-service` с присоединённым выводом |
| `make fe-dev` | Локальный запуск `npm run dev` для frontend (порт `3401`) |
| `make test` | Делегирует `services/backend` цель `test` |
| `make lint` | Делегирует `services/backend` цель `lint` |
| `make format` | Делегирует `services/backend` цель `format` (**изменяет файлы**) |
| `make full-check` | Последовательно `format lint test` (не запускать с `-j`) |

## `services/backend/Makefile`

| Команда | Что выполняет |
|---|---|
| `format` | `uv run ruff check . --fix`, `uv run ruff format .`, `sh scripts/check-format-excludes.sh` |
| `lint` | `uv run mypy src tests`, `uv run flake8 src tests` |
| `test` | `uv run pytest -m "not infrastructure"` (с `--cov-fail-under=90`) |
| `test-infra` | `uv run pytest -m infrastructure` (код 5 при отсутствии тестов считается 0) |
