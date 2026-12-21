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
- Транзакция БД: одна `AsyncSession` на запрос (`utils.database.get_session`),
  `commit` завершается **до** отправки начала ответа клиенту, поэтому следующий
  запрос без паузы (вход по `?token=` сразу после создания ссылки, повторный пинг)
  видит изменения. Исключение маршрута откатывает транзакцию; сбой `commit` даёт
  `500` со строковым `detail`, а не успешный ответ с потерянными данными.
  Поэтому каждая фабрика в `depends/repositories.py`, включая новые, подключает
  сессию через `Depends(get_session, scope="function")`: при scope по умолчанию
  (`request`) FastAPI закрывает зависимость уже после отправки ответа, а scope
  входит в ключ кэша зависимости — смешение форм даёт две сессии на запрос.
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
  - `folder_id` (необязательный UUID): только проекты, размещённые в этой папке
    (см. [папки проектов](#папки-проектов-010_folders)). Без параметра — все проекты
    каталога (корень), как раньше, **без обращения к БД**. Неизвестная папка → `404`
    «Папка не найдена», не-UUID → `400`; фильтры и сортировка проверяются раньше и
    при ошибке дают `400` без обращения к БД и каталогу.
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
- `ACCESS_SESSION_TTL_MINUTES` — время жизни сессии просмотра от последнего пинга в минутах (по умолчанию `30`, диапазон `5..1440`). Пинг позже этого срока открывает новую сессию.

### Таблицы БД (миграция `20261218_0002_project_accesses`)

- `project_accesses` — ссылки доступа учеников (`id`, `project_name`, `name`, уникальный `token`, `expires_at`, `created_at`, `updated_at`). Истёкшие и отозванные записи сохраняются для истории без автоудаления.
- `teacher_entry_tickets` — одноразовые тикеты входа преподавателя (`id`, уникальный SHA-256 `ticket_hash`, `project_name`, `expires_at`, `used_at`, `created_at`, `updated_at`).

### Маршруты API

- `GET /projects` и `GET /projects/{project_name}` дополнительно возвращают каноническое поле `presentation_url` (`<PRESENTATIONS_BASE_URL>/<encoded_project_name>/`), перезаписывающее одноимённое поле из `meta.json`.
- `GET /projects/{project_name}/accesses` (защищённый, `Cache-Control: no-store`) — список только активных доступов (`expires_at IS NULL OR expires_at > now()`), новых сверху. Каждый элемент содержит готовое поле `url` без сырого `token`, а даты `created_at` и `expires_at` нормализуются в UTC с суффиксом `Z`.
- `POST /projects/{project_name}/accesses` (защищённый, `Cache-Control: no-store`) — создание доступа (`{"name": str | null, "duration_hours": int | null}`, `duration_hours` в диапазоне `1..87600`, `null` = бессрочно).
- `DELETE /project-accesses/{access_id}` (защищённый, `Cache-Control: no-store`) — отзыв доступа по UUID: запись не удаляется, а получает `expires_at = now` (вместе с `updated_at`), поэтому ссылка пропадает из списка активных, а её история посещений сохраняется. Ответ `200 {"status": "ok"}`; отсутствующая, уже отозванная или истёкшая ссылка → `404` без изменения `expires_at`.
- `POST /projects/{project_name}/teacher-entry` (защищённый, `Cache-Control: no-store`) — выдача одноразового URL `<PRESENTATIONS_BASE_URL>/_auth/teacher?ticket=<raw>` (при отключённой защите — чистый `presentation_url` без записи в БД).
- `GET /teacher-entry/exchange?ticket=...` (внутренний для `presentations-nginx`) — атомарно погашает тикет, выставляет host-only cookie `tl_teacher_session` (stateless JWT `token_type="presentations_teacher"`, TTL = `REFRESH_TOKEN_EXPIRES_IN_DAYS`) и возвращает `302` на `/<encoded_project_name>/`.
- `GET /project-accesses/verify` (внутренний для `nginx auth_request`) — проверяет `X-Original-URI` (отклоняет `/`, `/index.html`, `meta.json`, dotfiles, `.`/`..` и зарезервированное имя проекта `_tl`) и cookie `tl_teacher_session` / `tl_project_access` или `?token=`. При валидном `?token=` выставляет host-only cookie `tl_project_access` с `Path=/<encoded_project_name>/`.
  - Успешный ответ `200` содержит `X-Accel-Expires` — срок кэша решения в nginx в секундах: `300` для преподавателя и бессрочной ссылки, `min(300, целых секунд до истечения)` для временной ссылки, `0` для входа по `?token=` (ответ с `Set-Cookie` не кэшируется). Ответ `401` заголовка не содержит и не кэшируется.
  - **Задержка отзыва:** nginx кэширует решение `200` до 5 минут, поэтому отозванная или истёкшая ссылка может открываться ещё до 5 минут. Прямой вызов `verify` отказывает сразу.

Подробности настройки `presentations-nginx` см. в [presentations-nginx.md](./presentations-nginx.md).

## Сессии просмотра (`009_access_analytics`)

### Таблица БД (миграция `20261221_0003_access_sessions`)

- `access_sessions` — сессии просмотра проекта по ссылке ученика: `id`, `project_access_id` (FK на `project_accesses.id`, `ON DELETE RESTRICT`), `started_at`, `last_seen_at`, `first_ip`/`last_ip` (`String(45)`, IPv4/IPv6), `user_agent` (`String(512)`, обрезается), `ping_count`. Индекс `(project_access_id, last_seen_at)`. Хранение бессрочное, автоочистки нет.
- Откат: `alembic downgrade 20261218_0002` удаляет только индекс и таблицу `access_sessions`.

### Маршруты API

- `POST /access-sessions/ping` (внутренний для `presentations-nginx`, проксируется с `POST /<project>/_tl/ping`, `Cache-Control: no-store`) — пинг скрипта heartbeat. Читает `X-Original-URI` (форма `/<project>/_tl/ping`; `_tl`, dotfiles и `..` отклоняются), `X-Real-IP`, `User-Agent` и cookie `tl_project_access`, `tl_teacher_session`, `tl_session`. Правила:
  - преподаватель (валидный `tl_teacher_session`) и режим без парольной защиты не учитываются: `200` без записи в БД и без cookie;
  - отсутствующая, неизвестная, истёкшая/отозванная или чужая (другой проект) cookie ссылки → `401`;
  - валидная cookie `tl_session` той же ссылки с `last_seen_at` моложе `ACCESS_SESSION_TTL_MINUTES` → атомарное продление (`last_seen_at`, `last_ip`, `ping_count + 1`), `200` без `Set-Cookie`;
  - иначе (нет cookie, невалидный UUID, сессия протухла или принадлежит другой ссылке) → новая запись и `Set-Cookie: tl_session=<uuid>; Path=/<encoded_project_name>/; HttpOnly; SameSite=lax` (без `Max-Age`, `Secure` — как у остальных cookie).
  - Ответ: `200 {"status": "ok"}`.
- `GET /projects/{project_name}/access-sessions?from=...&to=...` (защищённый, `Cache-Control: no-store`) — сессии всех ссылок проекта (включая истёкшие и отозванные), пересекающиеся с полуинтервалом `[from, to)`. `from`/`to` — ISO 8601 с часовым поясом; без пояса, `from >= to` или период больше 366 дней → `400`. Ответ — массив `{access_id, access_name, access_created_at, sessions: [{id, started_at, last_seen_at, duration_seconds, first_ip, last_ip, user_agent, ping_count}]}` в порядке ссылок (новые сверху), сессии по `started_at`; ссылки без сессий в периоде пропускаются, даты — UTC с суффиксом `Z`. Неизвестный проект → `[]`.
- При отключённой парольной защите статистика пустая: ученики не получают cookie ссылки.

## Папки проектов (`010_folders`)

Каталог `PROJECTS_PATH` смонтирован только для чтения, поэтому дерево папок
хранится в БД отдельно от файловой системы. Операции с папками никогда не меняют
файлы и каталоги проектов.

**Корень — источник всех проектов.** В корне всегда видны все проекты каталога;
размещение «в корне» не хранится. Папки — дополнительная организация: проект можно
разместить в любом числе папок (в том числе ни в одной), из корня он не исчезает.

### Таблицы БД (миграция `20261221_0004_folders`)

- `folders`: `id`, `parent_id` (FK на `folders.id`, `ON DELETE RESTRICT`, `NULL` —
  папка в корне), `name` (`String(100)`), `description` (`String(500)`, по умолчанию
  `''`), `created_at`, `updated_at`. Уникальный индекс `(parent_id, lower(name))
  NULLS NOT DISTINCT`: имя уникально в родителе без учёта регистра, включая корень.
- `project_placements`: `id`, `project_name` (`String(255)`), `folder_id` (`NOT NULL`,
  FK на `folders.id`, `ON DELETE RESTRICT`), `created_at`, `updated_at`; уникальность
  `(project_name, folder_id)`, индекс `folder_id`.
- Каскадного удаления нет: БД отклоняет удаление папки, у которой есть вложенные
  папки или размещения. Сервис перед удалением переносит содержимое явно.
- Откат: `alembic downgrade 20261221_0003` удаляет обе таблицы (структура папок
  теряется, проекты остаются видны в корне).

### Маршруты API

Все маршруты требуют cookie `access_token` при включённой защите (`401` без неё,
без обращения к БД). Ошибки — только строковый `detail`; `422`, `PUT` и `PATCH`
не используются.

- `GET /folders?parent_id=&name=&description=&sort_by=&sort_dir=` → `200`, карточки
  папок уровня `{id, name, description, parent_id, created_at, updated_at}` (даты —
  UTC с `Z`). Без `parent_id` — папки корня. Фильтры и `sort_dir` — как у
  `GET /projects`, `sort_by`: `name` или `description`; по умолчанию и как
  tie-breaker — наименование без учёта регистра по возрастанию. Неизвестный
  родитель → `404`.
- `GET /folders/{folder_id}` → `200`, карточка папки и `path` — карточки предков от
  корня без самой папки (`[]` для папки в корне). Неизвестная папка → `404`.
- `POST /folders` `{"name": "...", "description": "...", "parent_id": "<uuid>|null"}` →
  `200`, карточка новой папки. Пробелы по краям обрезаются; имя `1..100`, описание
  `0..500` символов, иначе `400` с названием поля и длиной; совпадение имени в
  родителе без учёта регистра → `400`; неизвестный родитель → `404`.
- `POST /folders/{folder_id}` `{"name": "...", "description": "..."}` → `200`, замена
  наименования и описания (родитель не меняется). Те же проверки, неизвестная
  папка → `404`.
- `POST /folders/actions` → `200 {"status": "ok"}` — пакетные действия в пределах
  одной исходной папки. Маршрут объявлен раньше `POST /folders/{folder_id}`.

```json
{
  "source_folder_id": "<uuid папки>|null (корень)",
  "projects": {"action": "move|copy|delete", "source_ids": ["<project_name>"], "target_id": "<uuid папки>|null"},
  "folders": {"action": "move|copy|delete", "source_ids": ["<uuid папки>"], "target_id": "<uuid папки>|null (корень)"}
}
```

Правила пакетного запроса:

- Нужен хотя бы один блок; `source_ids` — от `1` до `100` уникальных значений; для
  `delete` `target_id` обязан быть `null`; цель `move`/`copy` не равна исходной папке.
- **Проекты:** `move`/`copy` — только в папку (`target_id = null` → `400`). Из корня
  проект можно только скопировать (`move`/`delete` при `source_folder_id = null` →
  `400`). `copy` в папку, где проект уже размещён, → `400`; `move` в такую папку
  снимает только исходное размещение. `delete` снимает размещение в исходной папке и
  разрешено всегда — проект остаётся в корне и других папках.
- **Папки:** цель `move`/`copy` — папка или корень (`null`), не внутри перемещаемых
  папок (иначе `400` о циклическом перемещении). `copy` повторяет всё поддерево с
  новыми UUID и размещениями. `delete` удаляет только сами папки: вложенные папки
  поднимаются в исходную папку, размещения переносятся в неё с объединением
  совпадающих, а при удалении из корня снимаются (проекты и так видны в корне).
- Конфликт имён в цели или при подъёме → `400` с названием папки. Цель блока
  `projects` среди папок, удаляемых блоком `folders`, → `400`.
- Несуществующие исходная папка, цель или папка из `source_ids` → `404` «Папка не
  найдена»; проект, которого нет в `PROJECTS_PATH`, → `404` «Проект не найден»;
  элемент не из исходной папки → `400`.
- Весь запрос проверяется до первой записи и применяется в одной транзакции:
  сначала `projects`, затем `folders` (копия папки включает только что добавленные
  проекты). Изменения дерева (создание, изменение, пакет) сериализуются
  транзакционной блокировкой `pg_advisory_xact_lock`.

Примеры (с cookie преподавателя):

```sh
curl -sS -X POST "http://127.0.0.1:8400/folders" -H 'Content-Type: application/json' \
  -d '{"name": "Грамматика", "parent_id": null}'
curl -sS -X POST "http://127.0.0.1:8400/folders/actions" -H 'Content-Type: application/json' \
  -d '{"source_folder_id": null, "projects": {"action": "copy", "source_ids": ["eng_lesson"], "target_id": "<uuid>"}}'
curl -sS "http://127.0.0.1:8400/projects?folder_id=<uuid>&sort_by=name"
```

**Риск переименования каталога.** Размещения привязаны к `project_name`. Если
переименовать каталог проекта в `PROJECTS_PATH`, проект появится в корне под новым
именем, а его размещения в папках перестанут попадать в выдачу (строки остаются в
БД и снова сработают, если имя вернётся). Размещения исчезнувших каталогов
сохраняются и не показываются; их очистка не автоматизирована.

## Ученики и группы (`012_listeners`)

Справочник учеников преподавателя и групп. Ученик может состоять в любом числе
групп, в том числе ни в одной. Все три таблицы удаляются **мягко**: строка
остаётся в БД с `is_deleted = true` и `deleted_at`, а чтения сервисов видят только
активные строки (методы `*_active` репозиториев; базовые `get_by_id` / `get_all`
возвращают и удалённые строки, сервисы учеников их не используют).

### Таблицы БД (миграция `20261221_0005_students`)

- `students`: `id`, `last_name`, `first_name` (`String(100)`), `middle_name`
  (`String(100)`, по умолчанию `''`), `comment` (`String(1000)`, по умолчанию `''`),
  `is_deleted`, `deleted_at`, `created_at`, `updated_at`. Уникальности ФИО нет.
  Обязательно только имя: пустые `last_name` и `middle_name` (`''`) означают
  «нет»; Entity обрезает пробелы, фамилия и отчество — до 100 символов.
- `student_groups`: `id`, `name` (`String(100)`), `comment` (`String(1000)`, по
  умолчанию `''`), колонки мягкого удаления и временные метки. Частичный уникальный
  индекс `lower(name) WHERE is_deleted = false`: наименование удалённой группы
  можно занять снова.
- `student_group_members`: `id`, `student_id` (FK на `students.id`), `group_id`
  (FK на `student_groups.id`), колонки мягкого удаления и временные метки. Оба FK —
  `ON DELETE RESTRICT`: физическое удаление ученика или группы со связями БД
  отклоняет. Частичный уникальный индекс `(group_id, student_id) WHERE is_deleted =
  false`, индекс `student_id`. Повторное добавление в группу после исключения —
  новая строка связи.
- Откат: `alembic downgrade 20261221_0004` удаляет три таблицы вместе с данными,
  включая мягко удалённые строки.

### Маршруты API

Все маршруты требуют cookie `access_token` при включённой защите (`401` без неё).
Изменения — только `POST` и `DELETE`; ошибки — строковый `detail`; `422`, `PUT`
и `PATCH` не используются. `detail` не содержит ФИО и не перечисляет UUID.

| Маршрут | Ответ | Ошибки |
|---|---|---|
| `GET /students` | карточки `{id, last_name, first_name, middle_name, comment}` по ФИО | — |
| `GET /students/tree?search=` | секции `{group_id, name, students}` | `400`: `search` длиннее 200 символов |
| `GET /students/{student_id}` | карточка и `group_ids` (по наименованию групп) | `404` «Ученик не найден» |
| `POST /students` | карточка с `group_ids` | `400`: поля, повтор или неизвестный `group_ids` |
| `POST /students/{student_id}` | то же, полная замена полей и групп | `404`; `400` как у создания |
| `DELETE /students/{student_id}` | `{"status": "ok"}` | `404` |
| `GET /student-groups` | карточки `{id, name, comment}` по наименованию | — |
| `GET /student-groups/{group_id}` | карточка и `student_ids` (по ФИО) | `404` «Группа не найдена» |
| `POST /student-groups` | карточка со `student_ids` | `400`: поля, «Без группы», дубликат наименования, повтор или неизвестный `student_ids` |
| `POST /student-groups/{group_id}` | то же, полная замена полей и состава | `404`; `400` как у создания |
| `DELETE /student-groups/{group_id}` | `{"status": "ok"}` | `404` |

- Тела: `{"last_name": "", "first_name", "middle_name": "", "comment": "", "group_ids": []}`
  и `{"name", "comment": "", "student_ids": []}`. Пробелы по краям обрезаются;
  имя и наименование группы — `1..100`, фамилия и отчество — `0..100`, комментарий — `0..1000`
  символов; списки идентификаторов — уникальные, до 1000.
- Удалённый или неизвестный UUID: в пути — `404`, в `group_ids` / `student_ids`
  тела — `400`. Повторное удаление — `404`.
- Наименование группы уникально среди активных без учёта регистра и различия
  «ё»/«е»; «Без группы» (в любом регистре) зарезервировано. Смена регистра
  собственного наименования разрешена.
- Изменение состава: лишние активные связи мягко удаляются, недостающие
  вставляются новыми строками, у сохранившихся связей ничего не меняется.
- Удаление ученика мягко удаляет его и его активные связи; удаление группы — её
  и её связи, ученики не затрагиваются.
- Все изменения учеников и групп сериализуются `pg_advisory_xact_lock` с
  собственным ключом (не совпадает с ключом дерева папок).
- `GET /students/tree` объявлен раньше `GET /students/{student_id}`.

### Дерево и поиск

- Без поиска первой всегда идёт секция «Без группы» (`group_id: null`) с учениками
  без активных связей — даже пустая. Затем группы, где есть ученики, по
  наименованию, затем пустые группы по наименованию. Ученик из нескольких групп
  выводится в каждой; внутри секции — по непустым частям ФИО (фамилия, имя,
  отчество), как на экране: ученик без фамилии стоит по имени среди остальных.
- Сортировка строк: `casefold()` с заменой «ё» на «е» («Ёлкин» рядом с «Елкиным»),
  последний ключ — `id`. Тот же порядок у списков и у `group_ids` / `student_ids`.
- Поиск только по ученикам: запрос нормализуется (`casefold()`, «ё» → «е») и
  делится на слова; ученик подходит, если каждое слово — подстрока фамилии, имени
  или отчества («иванов ив», «петр» по отчеству). Наименования групп не ищутся.
  При непустом поиске секции без совпадений скрываются, включая «Без группы»; без
  совпадений ответ — `[]`. Пустой или пробельный `search` — поиск выключен.

Примеры (с cookie преподавателя):

```sh
curl -sS -X POST "http://127.0.0.1:8400/student-groups" -H 'Content-Type: application/json' \
  -d '{"name": "7А"}'
curl -sS -X POST "http://127.0.0.1:8400/students" -H 'Content-Type: application/json' \
  -d '{"last_name": "Иванов", "first_name": "Иван", "group_ids": ["<uuid>"]}'
curl -sS "http://127.0.0.1:8400/students/tree?search=иванов"
```
