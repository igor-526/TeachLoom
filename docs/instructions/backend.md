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
- Обработанные ошибки (`400`, `401`, `404`, `500`): JSON `{"detail": "<строка>"}`,
  без `422` в OpenAPI и без traceback при любом `DEBUG` (`401` также добавляет
  заголовок `Cache-Control: no-store` и документируется на маршрутах, которые
  его возвращают).
- `GET /health` → `200 {"status": "ok"}` (см. [api-health.md](api-health.md)).
- CORS по умолчанию разрешает `http://localhost:3400`, `http://127.0.0.1:3400`,
  `http://localhost:3401`, `http://127.0.0.1:3401` с `allow_credentials=True`.
  Переопределяется через `CORS_ORIGINS` (список через запятую или JSON-массив);
  wildcard `*` запрещён валидацией настроек.

## Авторизация преподавателя

Stateless JWT-авторизация (`HS256`, `PyJWT`) в `HttpOnly` cookie `access_token` и
`refresh_token` (`SameSite=Lax`, `Path=/`, без таблиц БД и миграций). Отсутствие
либо пустое/пробельное значение `TEACHER_PASSWORD_HASH` полностью отключает защиту.

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `TEACHER_PASSWORD_HASH` | *(пусто)* | Хеш пароля в формате `$pbkdf2-sha256$<rounds>$<salt>$<digest>` (совместим с `passlib`) |
| `SECRET_KEY` | *(пусто)* | Секрет подписи JWT; обязателен при включённой защите (в `production` запрещены слабые заглушки) |
| `JWT_ALGORITHM` | `HS256` | Алгоритм подписи JWT (поддерживается только `HS256`) |
| `ACCESS_TOKEN_EXPIRES_IN_MINUTES` | `15` | Срок жизни cookie `access_token` в минутах (`>= 1`) |
| `REFRESH_TOKEN_EXPIRES_IN_DAYS` | `7` | Срок жизни cookie `refresh_token` в днях (`>= 1`) |
| `AUTH_COOKIE_SECURE` | *(пусто)* | Явное переопределение флага `Secure` у cookie (`true`/`false`); по умолчанию `not DEBUG` |

> **Важно:** хеш `pbkdf2-sha256` содержит символы `$`. В `services/backend/.env`
> обязательно заключайте значение в **одинарные кавычки**, чтобы избежать
> интерполяции: `TEACHER_PASSWORD_HASH='$pbkdf2-sha256$600000$...'`. Все переменные
> передаются через `env_file` без секции `environment:` в `docker-compose.backend.yml`.

Генерация строки хеша из корня репозитория (после `cd services/backend && uv sync --locked`):

```sh
make be-hash-password
```

Команда запрашивает пароль без отображения (`getpass`), отклоняет пустую строку
и печатает готовую строку `TEACHER_PASSWORD_HASH='...'` в одинарных кавычках.

Публичные маршруты: `GET /health`, `GET /auth/status`, `POST /auth/login`,
`POST /auth/refresh`, `POST /auth/logout`, `/docs`, `/redoc`, `/openapi.json`.
Защищённые маршруты (`GET /projects`, `GET /projects/{project_name}`) при включённой
защите требуют валидную cookie `access_token` (иначе `401`).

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

- `GET /projects` → `200`, массив карточек `ProjectCard` по умолчанию по возрастанию
  полного имени папки (`project_name ASC`, строковая сортировка с учётом регистра).
  Каждая карточка содержит канонический `project_name` (имя папки),
  `presentation_url`, вычисляемый код языка `language` (`^eng_` → `"EN"`,
  `^cn_` → `"CN"` регистронезависимо, иначе `""`; перезаписывает поле из
  `meta.json`), обязательные строки `name`, `description`, даты `created_at` и
  `updated_at` в UTC (ISO 8601 с суффиксом `Z`) и прочие дополнительные поля без
  верхнеуровневых `sources` и `changes`.
  Поддерживаются query-параметры фильтрации и одиночной сортировки (разные фильтры
  объединяются по логике «И», tie-breaker сортировки — всегда `project_name ASC`):
  - `language` (повторяемый, логика «ИЛИ»): `""`, `"EN"`, `"CN"` (например `?language=&language=EN`).
  - `name`, `description`: регистронезависимые регулярные выражения длиной не более `200` символов (пустые и пробельные значения игнорируются).
  - `sort_by`: `language` (по русскому названию: «Английский», «Китайский», «Не определено»), `name` или `description` (через `casefold()`).
  - `sort_dir`: `asc` или `desc` (по умолчанию `asc` при указанном `sort_by`; `sort_dir` без `sort_by` → `400`).
- `GET /projects/{project_name}` → `200`, подробная карточка `ProjectDetail`
  одного проекта: все поля `ProjectCard` и обязательный массив `changes` объектов
  `ProjectChange` (обязательная дата `dt` в UTC с `Z`, строка `description` и
  дополнительные поля) в исходном порядке (`[]`, если поле отсутствует в
  `meta.json`), без верхнеуровневого `sources`.
- **Формат дат в `meta.json`:** поля `created_at`, `updated_at` и `changes[].dt`
  обязаны быть строками ISO 8601 с явным часовым поясом (`Z` или `±HH:MM`).
  Наивные даты, даты без времени, числовые строки (`"01.01"`, `"1700000000"`) и
  нестроковые значения отклоняются как повреждённые метаданные.
- Верхнеуровневое `sources` не валидируется и удаляется из ответа (массив, `null`,
  произвольное значение или отсутствие не мешают чтению). Верхнеуровневое `changes`
  валидируется как `list[ProjectChange]` в обоих маршрутах. Вложенные поля
  `sources`/`changes` внутри дополнительных объектов сохраняются.
- Отдельный маршрут истории отсутствует: запрос с лишним сегментом после имени
  проекта возвращает `404 {"detail": "Ресурс не найден"}`.

Примеры запросов (спецсимволы в имени папки кодируйте через URL-encoding):

```sh
curl -sS "http://127.0.0.1:8400/projects?language=&language=EN&sort_by=language&sort_dir=asc"
curl -sS "http://127.0.0.1:8400/projects/cn_2026-12-16_new_year_kitchen"
```

### Ошибки и изоляция

- `400` — недопустимое имя проекта (`.`, `..`, пустое имя, `/`, `\`, нулевой байт),
  а также некорректные query-параметры `GET /projects` (недопустимое значение
  `language`/`sort_by`/`sort_dir`, невалидное регулярное выражение, длина
  регулярки `> 200`, `sort_dir` без `sort_by`) — без обращения к файловой системе.
- `404` — каталог проекта или `meta.json` отсутствует, является символьной ссылкой
  либо объектом другого типа (не каталог / не обычный файл), а также лишние
  сегменты пути (включая удалённый маршрут истории).
- `500` — повреждённый или нечитаемый `meta.json` (ошибка чтения, невалидный UTF-8,
  невалидный JSON, включая `NaN`/`Infinity`, нарушение структуры, неверный тип
  присутствующего `changes` или невалидная/наивная дата в `created_at`,
  `updated_at`, `changes[].dt`) на `GET /projects/{project_name}`; отсутствие,
  не-каталог или недоступность корня `PROJECTS_PATH` на обоих маршрутах.
- В `GET /projects` сторонние файлы (например `index.html`), каталоги без
  метаданных, символьные ссылки и отдельные повреждённые проекты пропускаются,
  остальные рабочие проекты возвращаются.

## Доступы к проектам и вход преподавателя (`006_projects_access`)

### Переменные окружения (`services/backend/.env`)

- `PRESENTATIONS_BASE_URL` — базовый URL сервера презентаций (`http://` или `https://`, завершающие `/` удаляются, по умолчанию `http://127.0.0.1:8480`).
- `TEACHER_TICKET_TTL_SECONDS` — TTL одноразового тикета входа преподавателя в секундах (по умолчанию `60`, диапазон `10..600`).

### Таблицы БД (миграция `20261218_0002_project_accesses`)

- `project_accesses` — ссылки доступа учеников (`id`, `project_name`, `name`, уникальный `token`, `expires_at`, `created_at`, `updated_at`). Истёкшие записи сохраняются для истории без автоудаления.
- `teacher_entry_tickets` — одноразовые тикеты входа преподавателя (`id`, уникальный SHA-256 `ticket_hash`, `project_name`, `expires_at`, `used_at`, `created_at`, `updated_at`).

### Маршруты API

- `GET /projects` и `GET /projects/{project_name}` дополнительно возвращают каноническое поле `presentation_url` (`<PRESENTATIONS_BASE_URL>/<encoded_project_name>/`), перезаписывающее одноимённое поле из `meta.json`.
- `GET /projects/{project_name}/accesses` (защищённый, `Cache-Control: no-store`) — список только активных доступов (`expires_at IS NULL OR expires_at > now()`), новых сверху. Каждый элемент содержит готовое поле `url` без сырого `token`, а даты `created_at` и `expires_at` нормализуются в UTC с суффиксом `Z`.
- `POST /projects/{project_name}/accesses` (защищённый, `Cache-Control: no-store`) — создание доступа (`{"name": str | null, "duration_hours": int | null}`, `duration_hours` в диапазоне `1..87600`, `null` = бессрочно).
- `DELETE /project-accesses/{access_id}` (защищённый, `Cache-Control: no-store`) — отзыв (удаление) доступа по UUID.
- `POST /projects/{project_name}/teacher-entry` (защищённый, `Cache-Control: no-store`) — выдача одноразового URL `<PRESENTATIONS_BASE_URL>/_auth/teacher?ticket=<raw>` (при отключённой защите — чистый `presentation_url` без записи в БД).
- `GET /teacher-entry/exchange?ticket=...` (внутренний для `presentations-nginx`) — атомарно погашает тикет, выставляет host-only cookie `tl_teacher_session` (stateless JWT `token_type="presentations_teacher"`, TTL = `REFRESH_TOKEN_EXPIRES_IN_DAYS`) и возвращает `302` на `/<encoded_project_name>/`.
- `GET /project-accesses/verify` (внутренний для `nginx auth_request`) — проверяет `X-Original-URI` (отклоняет `/`, `/index.html`, `meta.json`, dotfiles и `.`/`..`) и cookie `tl_teacher_session` / `tl_project_access` или `?token=`. При валидном `?token=` выставляет host-only cookie `tl_project_access` с `Path=/<encoded_project_name>/`.

Подробности настройки `presentations-nginx` см. в [presentations-nginx.md](./presentations-nginx.md).
