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
- Идентификаторы в путях: UUID (исключение — файловый ресурс `/projects`, где используется полное имя папки).
- Обработанные ошибки (`400`, `404`, `500`): JSON `{"detail": "<строка>"}`,
  без `422` в OpenAPI и без traceback при любом `DEBUG`.
- `GET /health` → `200 {"status": "ok"}` (см. [api-health.md](api-health.md)).
- CORS по умолчанию разрешает `http://localhost:3400`, `http://127.0.0.1:3400`,
  `http://localhost:3401`, `http://127.0.0.1:3401`. Переопределяется через
  `CORS_ORIGINS` (список через запятую или JSON-массив).

## Чтение проектов (`PROJECTS_PATH`)

Backend читает метаданные проектов PresentationMaster напрямую с диска на каждый
запрос без БД и кэша. Поддерживаются только непосредственные дочерние каталоги
корня с обычным файлом `meta.json` в UTF-8 (с BOM или без него).

### Настройка и подключение в Docker Compose

- Класс настроек `ProjectsSettings` (`services/backend/src/settings.py`) хранит
  единственное поле `PROJECTS_PATH` (по умолчанию `/srv/PresentationMaster/output`).
  Путь обязан быть абсолютным; существование и доступность каталога при старте не
  проверяются, чтобы недоступность диска не блокировала `GET /health`.
- В `.docker-compose/docker-compose.backend.yml` каталог подключается **только** к
  `backend-service` (не к `backend-migration`) как bind mount с `read_only: true`
  и `create_host_path: false` — каталог должен существовать на хосте заранее.
- Все переменные окружения backend описываются в `services/backend/.env` (и
  отражены в `services/backend/.env.example`) и передаются через `env_file` —
  секция `environment:` в `.docker-compose/docker-compose.backend.yml` не
  используется. При отсутствии `PROJECTS_PATH` в `.env` применяется значение по
  умолчанию `/srv/PresentationMaster/output` и в `volumes`, и в `ProjectsSettings`.
- Чтобы переопределить путь, задайте абсолютный `PROJECTS_PATH` в
  `services/backend/.env` и запускайте/пересоздавайте контейнер через `make be`
  (или с `--env-file services/backend/.env`), чтобы точка монтирования
  `${PROJECTS_PATH:-/srv/PresentationMaster/output}` и переменная внутри процесса
  совпадали. Не задавайте `PROJECTS_PATH` только в оболочке хоста без записи в
  `services/backend/.env` и не запускайте Compose без `--env-file services/backend/.env`.

### Эндпоинты

- `GET /projects` → `200`, массив карточек `ProjectCard` по возрастанию полного
  имени папки (строковая сортировка с учётом регистра). Каждая карточка содержит
  канонический `project_name` (имя папки), обязательные строки `name`,
  `description`, `created_at`, `updated_at` и прочие дополнительные поля без
  верхнеуровневых `sources` и `changes`.
- `GET /projects/{project_name}` → `200`, подробная карточка `ProjectDetail`
  одного проекта: все поля `ProjectCard` и обязательный массив `changes` объектов
  `ProjectChange` (обязательные строки `dt`, `description` и дополнительные поля)
  в исходном порядке (`[]`, если поле отсутствует в `meta.json`), без
  верхнеуровневого `sources`.
- Верхнеуровневое `sources` не валидируется и удаляется из ответа (массив, `null`,
  произвольное значение или отсутствие не мешают чтению). Верхнеуровневое `changes`
  валидируется как `list[ProjectChange]` в обоих маршрутах. Вложенные поля
  `sources`/`changes` внутри дополнительных объектов сохраняются.
- Отдельный маршрут истории отсутствует: запрос с лишним сегментом после имени
  проекта возвращает `404 {"detail": "Ресурс не найден"}`.

Примеры запросов (спецсимволы в имени папки кодируйте через URL-encoding):

```sh
curl -sS "http://127.0.0.1:8400/projects"
curl -sS "http://127.0.0.1:8400/projects/cn_2026-12-16_new_year_kitchen"
```

### Ошибки и изоляция

- `400` — недопустимое имя проекта (`.`, `..`, пустое имя, `/`, `\`, нулевой байт),
  без обращения к файловой системе.
- `404` — каталог проекта или `meta.json` отсутствует, является символьной ссылкой
  либо объектом другого типа (не каталог / не обычный файл), а также лишние
  сегменты пути (включая удалённый маршрут истории).
- `500` — повреждённый или нечитаемый `meta.json` (ошибка чтения, невалидный UTF-8,
  невалидный JSON, включая `NaN`/`Infinity`, нарушение структуры или неверный тип
  присутствующего `changes`) на `GET /projects/{project_name}`; отсутствие,
  не-каталог или недоступность корня `PROJECTS_PATH` на обоих маршрутах.
- В `GET /projects` сторонние файлы (например `index.html`), каталоги без
  метаданных, символьные ссылки и отдельные повреждённые проекты пропускаются,
  остальные рабочие проекты возвращаются.
