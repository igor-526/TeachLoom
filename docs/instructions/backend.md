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

## Расписание (`013_calendar`)

Воркспейсы (календари) преподавателя и разовые занятия в них. У занятия ровно один
участник — ученик или группа. Повторяющихся занятий и скрытия дней нет; шаблоны
заполняют пустые недели обычными разовыми занятиями (раздел «Шаблоны расписания»).
Обе таблицы удаляются **мягко**: чтения сервисов видят только активные строки
(методы `*_active`; базовые `get_by_id` / `get_all` возвращают и удалённые).

### Таблицы БД (миграция `20261222_0006_calendar`)

- `calendar_workspaces`: `id`, `name` (`String(100)`), колонки мягкого удаления и
  временные метки. Частичный уникальный индекс `uq_calendar_workspaces_lower_name`
  по `lower(name) WHERE is_deleted = false`: наименование удалённого воркспейса
  можно занять снова.
- `calendar_events`: `id`, `workspace_id` (FK на `calendar_workspaces.id`, `NOT
  NULL`), `student_id` (FK на `students.id`, `NULL`), `group_id` (FK на
  `student_groups.id`, `NULL`), `starts_at`, `ends_at` (`timestamptz`), колонки
  мягкого удаления и временные метки. Все три FK — `ON DELETE RESTRICT`:
  физическое удаление воркспейса, ученика или группы с занятиями БД отклоняет.
  Частичный индекс `ix_calendar_events_workspace_id_starts_at` по `(workspace_id,
  starts_at) WHERE is_deleted = false`. Правила «ровно один участник», порядок и
  длительность проверяет Entity, `CheckConstraint` нет.
- Миграция создаёт только схему и данных не вставляет. Откат: `alembic downgrade
  20261221_0005` удаляет обе таблицы вместе с данными, включая мягко удалённые
  строки; таблицы учеников и групп не затрагиваются.

### Штатное сидирование и основной воркспейс

- Справочные данные лежат в пакете `services/backend/src/seeds/` (только данные и пустой
  `__init__.py`): JSON-источник с явным строковым UUID в поле `id` каждой записи. Файл
  `seeds/calendar_workspaces.json` содержит основной воркспейс
  `0c0a1e4d-2026-4c13-8013-000000000001` «Основной». UUID одинаков во всех
  установках и не генерируется при развёртывании. Сидирование — инфраструктурная утилита
  вне `core`: ни протоколов, ни методов сидирования в ядре и в сервисных фейках нет.
- Запуск — `lifespan` в `main.py` до приёма запросов, если `SEEDING_ENABLED=true`
  (по умолчанию). `run_seeding()` из `utils/seeding.py` открывает одну сессию и одну
  транзакцию, берёт `acquire_seeding_lock` (`pg_advisory_xact_lock` с собственным ключом,
  функция в `repositories/seeding_lock_repository.py`): параллельные старты идут по
  очереди. Воркспейсы передаются в `CalendarWorkspaceRepository.upsert_many`.
  Затем из `seeds/user_settings.json` добавляются только отсутствующие пользовательские настройки.
  Ошибка чтения, проверки или записи (например, запись без UUID) откатывает транзакцию и
  прерывает старт backend.
- Для воркспейсов общий `AbstractRepository.upsert_many` (доступен всем репозиториям)
  выполняет пакетный `INSERT … ON CONFLICT (id) DO UPDATE` только для изменившейся (с учётом
  `NULL`) или мягко удалённой строки, поэтому повторный старт не меняет `updated_at`;
  `id` и `created_at` не обновляются, мягко удалённая строка восстанавливается. Записи,
  пропавшие из источника, не удаляются.
- **Порядок: миграции до старта backend.** Без таблиц сидирование падает и
  backend не стартует. `make be-migrate` выполняется перед `make be`; `deploy.sh`
  выполняет `alembic upgrade head` до перезапуска контейнеров. После отката и
  повторного применения миграции основной воркспейс создаётся следующим стартом
  backend.
- Через API основной воркспейс нельзя переименовать или удалить. Если его строку
  пометили удалённой напрямую в БД, рестарт backend восстанавливает её
  (`is_deleted = false`, `deleted_at = NULL`).
- `SEEDING_ENABLED=false` — только для аварийного старта без сидирования; тесты
  выставляют `false` в `tests/conftest.py`.

### Маршруты API

Все маршруты требуют cookie `access_token` при включённой защите (`401` без неё).
Изменения — только `POST` и `DELETE` по UUID в пути; ошибки — строковый `detail`
без UUID и ФИО; `422`, `PUT` и `PATCH` не используются (невалидный UUID или тело —
`400` «Проверьте параметры запроса»).

| Маршрут | Ответ | Ошибки |
|---|---|---|
| `GET /calendar-workspaces` | карточки `{id, name, is_main}`: основной, затем по наименованию | — |
| `POST /calendar-workspaces` | карточка | `400`: наименование, дубликат |
| `POST /calendar-workspaces/{workspace_id}` | карточка | `400`: основной, наименование, дубликат; `404` |
| `DELETE /calendar-workspaces/{workspace_id}` | `{"status": "ok"}` | `400`: основной; `404` |
| `GET /calendar-workspaces/{workspace_id}/events?from=&to=` | карточки `{id, workspace_id, student_id, group_id, starts_at, ends_at, status_id, comment}` | `400`: интервал; `404` |
| `POST /calendar-workspaces/{workspace_id}/events` | карточка занятия | `400`: участник, время; `404` |
| `POST /calendar-events/{event_id}/time` | карточка занятия | `400`: время; `404` |
| `DELETE /calendar-events/{event_id}` | `{"status": "ok"}` | `404` |

- Тела: `{"name"}` для создания и переименования воркспейса;
  `{"student_id", "group_id", "starts_at", "ends_at"}` для создания занятия (ровно
  одно из `student_id` / `group_id`, второе `null` или отсутствует), с необязательными
  `status_id` и `comment`;
  `{"starts_at", "ends_at"}` для изменения времени.
- Наименование воркспейса: после обрезки пробелов `1..100` символов, уникально
  среди активных без учёта регистра и различия «ё»/«е» (включая «основной»).
  Смена регистра собственного наименования разрешена. Сортировка списка — та же
  нормализация, последний ключ — `id`.
- Основной воркспейс определяется по UUID из пути до чтения БД: переименование
  отклоняется при любом теле, включая то же наименование.
- Удаление воркспейса мягко удаляет его и все его активные занятия в одной
  транзакции; занятия других воркспейсов не затрагиваются.
- Изменение времени не меняет и не проверяет воркспейс, ученика и группу:
  занятие удалённого ученика переносится. Удалённое занятие не восстанавливается
  (`404`). Мягкое удаление ученика или группы занятия не скрывает.
- Изменения воркспейсов, создание и изменение времени занятий и применение шаблона
  сериализуются `pg_advisory_xact_lock` с собственным ключом (не совпадает с ключами
  папок, учеников, сидирования и шаблонов). Изменение времени и удаление занятия —
  условный `UPDATE … WHERE is_deleted = false`; удаление идёт без блокировки:
  оно не может заполнить неделю.

### Время и интервал

- `starts_at`, `ends_at`, `from`, `to` — ISO 8601 **с** часовым поясом; время без
  пояса отклоняется. Хранение и ответ — UTC с суффиксом `Z`
  (`10:00:00+03:00` → `07:00:00Z`).
- Окончание позже начала, длительность не больше 24 часов. Пересечения занятий
  разрешены. Правило «начало и окончание в один локальный день» проверяет только
  frontend: backend не знает пояса преподавателя.
- `GET …/events` возвращает активные занятия, пересекающие полуинтервал
  `[from, to)` (`starts_at < to AND ends_at > from`), по `starts_at`, затем `id`.
  `to` позже `from`, интервал не длиннее 42 суток. Границы недели считает
  frontend в поясе браузера.

Тексты `detail`: «Воркспейс не найден», «Занятие не найдено», «Основной воркспейс
нельзя удалить», «Основной воркспейс нельзя переименовать», «Воркспейс с таким
наименованием уже есть», «Наименование воркспейса должно содержать от 1 до 100
символов без пробелов по краям», «Укажите ученика или группу», «Указан
несуществующий ученик», «Указана несуществующая группа», «Укажите время с часовым
поясом», «Окончание занятия должно быть позже начала», «Занятие не может длиться
больше 24 часов», «Конец интервала должен быть позже начала», «Интервал не должен
превышать 42 суток».

Примеры (с cookie преподавателя):

```sh
curl -sS "http://127.0.0.1:8400/calendar-workspaces"
curl -sS -X POST "http://127.0.0.1:8400/calendar-workspaces/<workspace_id>/events" \
  -H 'Content-Type: application/json' \
  -d '{"student_id": "<uuid>", "starts_at": "2026-12-22T10:00:00+03:00", "ends_at": "2026-12-22T11:00:00+03:00"}'
curl -sS "http://127.0.0.1:8400/calendar-workspaces/<workspace_id>/events?from=2026-12-21T00:00:00%2B03:00&to=2026-12-28T00:00:00%2B03:00"
```

## Шаблоны расписания (`014_calendar_templates`)

Общие для всех воркспейсов циклы из 1..52 недель с относительными занятиями (день
недели и минуты от местной полуночи). Применение создаёт обычные разовые занятия
013 только в полностью пустых неделях выбранного воркспейса. Шаблоны — плановые
данные без истории: удаляются **физически**, связи занятий с шаблоном, журнала и
отметок применения нет.

### Таблицы БД (миграция `20261222_0007_calendar_templates`)

- `calendar_templates`: `id`, `name` (`String(100)`), временные метки. Уникальный
  индекс `uq_calendar_templates_lower_name` по `lower(name)` без `WHERE`: имя
  удалённого шаблона сразу свободно.
- `calendar_template_weeks`: `id`, `template_id` (FK `ON DELETE CASCADE`),
  `position` (`Integer`), временные метки. `UNIQUE (template_id, position)
  DEFERRABLE INITIALLY IMMEDIATE` (`uq_calendar_template_weeks_template_id_position`):
  уникальность проверяется в конце оператора, поэтому сдвиг и обмен позиций — один
  `UPDATE` без временных значений.
- `calendar_template_events`: `id`, `week_id` (FK `ON DELETE CASCADE`), `student_id`
  и `group_id` (FK `ON DELETE RESTRICT`, `NULL`), `weekday`, `start_minute`,
  `end_minute` (`SmallInteger NOT NULL`), временные метки; индекс
  `ix_calendar_template_events_week_id`. Дат, UTC, статусов и данных CRM нет.
- `calendar_events` ссылок на шаблоны не получает: каскад удаления шаблона не может
  затронуть расписание. Правила (позиции, день, минуты, участник) проверяют Entity и
  сервисы, `CheckConstraint` нет.
- Миграция создаёт только схему, родитель — `20261222_0006`, голова одна. Откат
  `alembic downgrade 20261222_0006` удаляет индексы и три таблицы шаблонов;
  воркспейсы и занятия, в том числе созданные применением, остаются.

### Маршруты API

Контракт как у 013: cookie `access_token` при включённой защите (`401`), только
`GET`/`POST`/`DELETE`, UUID в пути, успех `200`, ошибки — строковый `detail`,
невалидный UUID или тело — `400` «Проверьте параметры запроса», `422` нет.

| Маршрут | Тело → ответ | Ошибки |
|---|---|---|
| `GET /calendar-templates` | → `[{id, name}]` по наименованию без учёта регистра и «ё»/«е», затем `id` | — |
| `POST /calendar-templates` | `{name, weeks_count = 1}` → `{id, name}` | `400`: наименование, дубликат, число недель |
| `POST /calendar-templates/{template_id}` | `{name}` → `{id, name}` | `400`: наименование, дубликат; `404` |
| `DELETE /calendar-templates/{template_id}` | → `{"status": "ok"}` | `404` |
| `POST /calendar-templates/{template_id}/apply` | `{workspace_id, start_week, weeks_count, timezone}` → `{created_events, skipped_weeks}` | `400`: период, пояс, участник, время; `404`: воркспейс, шаблон |
| `GET /calendar-templates/{template_id}/weeks` | → `[{id, template_id, position}]` по позиции | `404` |
| `POST /calendar-templates/{template_id}/weeks` | без тела → карточка новой пустой последней недели | `400`: 52 недели; `404` |
| `POST /calendar-template-weeks/{week_id}/duplicate` | без тела → карточка копии сразу после исходной | `400`: 52 недели; `404` |
| `POST /calendar-template-weeks/{week_id}/clear` | без тела → `{"status": "ok"}` | `404` |
| `POST /calendar-template-weeks/{week_id}/swap` | `{other_week_id}` → `{"status": "ok"}` | `400`: та же неделя, разные шаблоны; `404` |
| `DELETE /calendar-template-weeks/{week_id}` | → `{"status": "ok"}` | `400`: единственная неделя; `404` |
| `GET /calendar-template-weeks/{week_id}/events` | → `[{id, week_id, student_id, group_id, weekday, start_minute, end_minute}]` по дню, началу, `id` | `404` |
| `POST /calendar-template-weeks/{week_id}/events` | `{student_id, group_id, weekday, start_minute, end_minute}` → карточка | `400`: участник, день, время; `404` |
| `POST /calendar-template-events/{event_id}/time` | `{weekday, start_minute, end_minute}` → карточка | `400`: день, время; `404` |
| `DELETE /calendar-template-events/{event_id}` | → `{"status": "ok"}` | `404` |

- Наименование шаблона: после обрезки пробелов `1..100` символов, уникально без
  учёта регистра и различия «ё»/«е»; смена регистра собственного разрешена. Шаблон
  создаётся только пустым (`weeks_count` `1..52`, по умолчанию 1), без импорта из
  расписания и копирования целиком. Удаление каскадом убирает недели и занятия
  шаблона, занятия расписания не меняются.
- Занятие шаблона: ровно одно из `student_id` / `group_id` (активный ученик или
  группа при создании), `weekday` `1..7` (ISO, 1 — понедельник), `start_minute`
  `0..1439`, `end_minute` `1..1440` (1440 — следующая полночь) и позже начала.
  Перенос не перепроверяет участника и не меняет неделю.

### Правила недель

- Позиции недель шаблона — `1..N` без пропусков, `1 <= N <= 52`. Добавление ставит
  пустую неделю в конец (`N+1`). Копия вставляется сразу после исходной (`p+1`),
  следующие сдвигаются вперёд; занятия копии получают новые UUID и не связаны с
  исходными. Добавление и копия при `N = 52` — `400`.
- Очистка удаляет только занятия недели, сама неделя и позиции остаются (разрешена
  и для единственной недели).
- Обмен меняет позиции двух разных недель одного шаблона вместе с содержимым
  (одним `UPDATE`); обмен с собой или с неделей другого шаблона — `400`.
- Удаление недели убирает её занятия каскадом и сдвигает следующие назад;
  единственную неделю удалить нельзя (`400`).

### Применение

- `start_week` — дата понедельника `YYYY-MM-DD`, `weeks_count` `1..52`, `timezone` —
  известный пояс IANA (frontend передаёт пояс браузера). Неверные значения — `400`
  до обращения к БД.
- Для смещения `i = 0..weeks_count-1` целевая неделя начинается с `start_week + 7·i`
  суток и берёт неделю шаблона с позицией `1 + i mod N`: цикл всегда начинается с
  недели 1, последний цикл может быть неполным, пропуски фазу не сдвигают.
- Границы недели — местные полуночи двух понедельников в поясе `timezone` (неделя
  с переводом часов длится 167 или 169 часов). Неделя занята, если хоть одно
  неудалённое занятие этого воркспейса пересекает её полуинтервал (`starts_at <
  конец AND ends_at > начало`), независимо от участника; занятая неделя
  пропускается целиком и считается в `skipped_weeks`. Пустая неделя шаблона ничего
  не создаёт и пропуском не считается.
- Время занятий считается по местным часам: занятие 10:00 остаётся 10:00 и после
  смены смещения. Несуществующее или неоднозначное из-за перевода часов местное
  время, удалённый ученик или группа хотя бы в одном переносимом занятии — `400`,
  не создаётся ничего. Участники занятых и пустых по шаблону недель не проверяются.
- Создание — один `bulk_create` обычных занятий 013 в транзакции запроса;
  пересечения создаваемых занятий друг с другом разрешены.

### Блокировки

- Применение: `pg_advisory_xact_lock` записи расписания (ключ 013) → строка шаблона
  `SELECT … FOR UPDATE` → чтение цикла и занятости → `INSERT`. Той же advisory
  ждут создание и перенос занятий 013 и изменения воркспейсов: два одновременных
  применения к одной неделе дают ровно один набор, второе видит неделю занятой.
- Создание и переименование шаблона — advisory `CALENDAR_TEMPLATES_LOCK_KEY`
  (`repositories/calendar_template_repository.py`; отличается от ключа сидирования).
  Изменения недель и занятий шаблона и удаление шаблона берут только строку шаблона
  `FOR UPDATE` и затем перечитывают неделю или занятие (параллельное удаление даёт
  `404`). Редактирование шаблона не ждёт блокировку расписания, поэтому цикла
  ожидания нет.

### Ограничения повтора применения

- Повтор с теми же параметрами заново оценивает занятость: заполненные недели
  пропускаются (пример задачи: первый вызов `{created_events: 4, skipped_weeks: 1}`,
  повтор — `{0, 5}`).
- Полностью освобождённая неделя (все занятия удалены или перенесены за её
  пределы) снова считается пустой и заполняется по **текущей** версии шаблона:
  без истории она неотличима от никогда не заполненной.
- Созданные занятия самостоятельны: изменение или удаление шаблона их не меняет.
  Отката применения, синхронизации и фонового повторения нет.

Тексты `detail`: «Шаблон не найден», «Неделя шаблона не найдена», «Занятие шаблона не
найдено», «Воркспейс не найден», «Наименование шаблона должно содержать от 1 до 100
символов без пробелов по краям», «Шаблон с таким наименованием уже есть», «Число
недель шаблона должно быть от 1 до 52», «В шаблоне не может быть больше 52 недель»,
«Нельзя удалить единственную неделю шаблона», «Выберите другую неделю для обмена»,
«Недели принадлежат разным шаблонам», «Укажите ученика или группу», «Укажите день
недели от 1 (понедельник) до 7 (воскресенье)», «Время занятия шаблона должно быть в
пределах суток», «Окончание занятия должно быть позже начала», «Указан
несуществующий ученик», «Указана несуществующая группа», «Число недель применения
должно быть от 1 до 52», «Первая неделя должна начинаться с понедельника»,
«Неизвестный часовой пояс», «Время занятия шаблона не существует или неоднозначно из-за
перевода часов», «В шаблоне есть занятие удалённого ученика», «В шаблоне есть занятие
удалённой группы».

Пример применения (с cookie преподавателя):

```sh
curl -sS -X POST "http://127.0.0.1:8400/calendar-templates/<template_id>/apply" \
  -H 'Content-Type: application/json' \
  -d '{"workspace_id": "<uuid>", "start_week": "2027-01-11", "weeks_count": 5, "timezone": "Europe/Moscow"}'
```

## Статусы занятий в календаре (`015_calendar_statuses`)

Миграция `20261222_0008` добавляет таблицу пользовательских настроек `user_settings`
(префикс отделяет её от конфигурации приложения `src/settings.py`) с UUID, уникальным `key`
длиной до 128 символов, необязательным `name` до 255 символов, обязательным
`value` типа JSONB и временными метками. При старте после миграции штатное
сидирование добавляет `calendar.event_statuses` с UUID
`00000000-0000-4000-8000-000000000015`, названием «Статусы занятий в календаре»
и пустым массивом. Повторный запуск сохраняет правки. Конфликт ключа и UUID
откатывает всю транзакцию сидирования. Если при чистой установке сидирование
выключено, чтение отсутствующей настройки вернёт 404. Для создания записи
включите `SEEDING_ENABLED` и запустите backend после применения миграций.

У всех карточек расписания есть обязательное поле `status_id`. Старые занятия,
новые занятия и результаты применения шаблонов получают `null`. Изменение
времени сохраняет статус. При откате к ревизии `20261222_0007` таблица настроек,
колонка статуса и частичный индекс удаляются вместе с назначениями.

### API пользовательских настроек и расписания

Требуется cookie преподавателя при включённой защите. Все успешные ответы имеют
код 200. Ошибки 400, 401, 404 и 500 возвращают строковый `detail`.

| Маршрут | Тело | Результат |
|---|---|---|
| `GET /user-settings/calendar-statuses` | — | Общий справочник для всех воркспейсов |
| `POST /user-settings/{setting_id}/calendar-statuses` | `{name, color}` для создания или `{id, name, color}` для изменения | Актуальный справочник |
| `POST /user-settings/{setting_id}/calendar-statuses/order` | `{ids}` — UUID всех текущих статусов в новом порядке | Актуальный справочник в новом порядке |
| `POST /user-settings/{setting_id}/calendar-statuses/remove` | `{id}` | Актуальный справочник после снятия статуса со всех занятий |
| `POST /calendar-events/{event_id}/status` | `{status_id}` с UUID либо явным `null` для снятия | Карточка занятия |

Справочник содержит `id`, `key`, `name` (допускает `null`), массив `statuses`
из `{id, name, color}` в порядке, заданном преподавателем, палитру `palette` и отдельный серый
образец `no_status_color` для занятий без статуса. Каждый образец содержит
`code`, `name`, `color` и `contrast_color`. Последние два значения задают фон и
текст в формате `#RRGGBB`. Для создания и изменения сервис принимает только
коды `blue`, `green`, `red`, `orange`. Допускаются одинаковые цвета. Название
после обрезки пробелов содержит от 1 до 50 символов, уникально без учёта
регистра. «Без статуса» зарезервировано. Нарушения этих правил и назначение
неизвестного статуса возвращают 400. Для отсутствующей настройки, изменения
или удаления отсутствующего статуса и обращения к удалённому занятию ответ 404.

Назначение берёт блокировку расписания, затем блокирует строку настройки
через `SELECT FOR UPDATE`. Изменения справочника используют ту же блокировку
строки. Удаление статуса в одной транзакции очищает ссылки во всех воркспейсах
по индексу `ix_calendar_events_status_id`, включая мягко удалённые записи,
и сохраняет новый список. Занятия остаются на своих местах.

Порядок статусов — порядок элементов JSON-массива настройки, отдельного поля
позиции нет. Новый статус добавляется в конец, изменение названия или цвета
сохраняет позицию, удаление сохраняет порядок остальных. Перестановка под той же
блокировкой строки перечитывает список и принимает `ids` только как точную
перестановку текущих UUID: та же длина, без повторов и посторонних значений,
пустой массив только для пустого справочника. Иначе ответ 400 «Список статусов
изменился, обновите страницу» без записи. Чужой `setting_id` — 404.

Ревизия `20261222_0008` до выпуска создавала таблицу `settings` и исправлена на
месте. Если тестовая БД уже была на этой ревизии со старой таблицей, до обновления
рабочей копии выполните `alembic downgrade 20261222_0007`, затем `alembic upgrade head`
и запустите backend для штатного сидирования. Откат удаляет справочник и
назначения: если они нужны, заранее сохраните `value` настройки и `calendar_events.status_id`.


## Подробности занятия (`016_calendar_event_drawer`)

Ревизия `20261225_0009` добавляет nullable `calendar_events.comment` типа
`String(2047)`. У старых занятий и занятий из шаблона поле равно `null`.
Откат до `20261222_0008` удаляет столбец с комментариями.

| Маршрут | Тело | Ответ |
|---|---|---|
| `POST /calendar-workspaces/{workspace_id}/events` | Участник и время, необязательные `status_id` и `comment` | `200` с карточкой |
| `POST /calendar-events/{event_id}/details` | Обязательные `status_id` и `comment`, каждое допускает `null` | `200` с карточкой |

Комментарий — текст с переносами, до 2047 кодовых точек Unicode. Пустая строка
и `null` сохраняются как `null`. Неизвестный статус, превышение лимита, нулевой
символ и пропуск обязательного поля дают `400` с `detail`.
При верном запросе для неизвестного или мягко удалённого занятия возвращается
`404`. Статус и комментарий обновляются одним условным `UPDATE` активной записи.
Выбор статуса сериализуется с удалением статуса через блокировку настройки,
после общей блокировки воркспейсов. Маршруты `/status` и `/time` возвращают
комментарий в карточке и сохраняют его значение.
