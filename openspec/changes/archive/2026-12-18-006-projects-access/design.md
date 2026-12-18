# Design

## Context

Мотивация и состав изменений описаны в `proposal.md`.

**Исходная база TeachLoom (на 2026-12-18, `HEAD 8a0c228` + незакоммиченная реализация `005-teacher-access-system`):**
- **Backend (`services/backend`):** FastAPI, Python `3.15.3`, Pydantic v2, SQLAlchemy Core (`asyncpg`, `utils/basemodel.py` с `metadata`, `uuid_pk`, `timestamp_columns`), Alembic (`20261217_0001_initial.py`), `AbstractRepository`, `BaseRepositoryProtocol`, `Entity`, `TimeStampMixin`, `get_session` (одна транзакция на HTTP-запрос). В `models/__init__.py` таблиц пока нет. Проекты читаются с диска (`PROJECTS_PATH`) через `ProjectsReaderProtocol` / `FileProjectsReader`. В `.docker-compose/docker-compose.backend.yml` секция `environment:` отсутствует.
- **Фактический контракт `005-teacher-access-system` (16/16 задач, ожидает `quality_gate`):**
  - `AuthSettings` (`TEACHER_PASSWORD_HASH`, `AUTH_COOKIE_SECURE`, `SECRET_KEY`, `JWT_ALGORITHM=HS256`, `ACCESS_TOKEN_EXPIRES_IN_MINUTES=15`, `REFRESH_TOKEN_EXPIRES_IN_DAYS=7`).
  - `SecurityProtocol` (`core/protocols/utils/security_protocol.py`) и `JwtSecurity` (`utils/security.py`, есть внутренний `_create_token(subject, token_type, expires_delta)`).
  - `AuthService` (`core/services/auth_service.py`: `get_status`, `verify_access`, `login`, `refresh`), `AuthTokenPair` (`core/schemas/projections/auth.py`), `UnauthorizedError` (HTTP `401`), `UNAUTHORIZED_RESPONSE` (`api/responses.py`).
  - `require_teacher_access` (`depends/auth.py`), `_is_secure_cookie()` (`api/auth.py`).
  - `api/projects.py` защищён через `dependencies=[Depends(require_teacher_access)]`.
  - Frontend `apiFetch` (`src/api/client.ts`) отправляет `credentials: "include"` и выполняет single-flight refresh при `401`.
- **Презентации (`/srv/PresentationMaster/output/`):** у всех 5 проверенных каталогов есть `index.html`, `css/`, `js/`, `assets/` (до 130+ файлов) и `meta.json` (167 КБ, содержит скрываемое `sources`). Все `index.html` используют относительные пути (`css/...`, `js/...`, `assets/...`). В корне лежит общий `index.html`.
- **Инфраструктура (`.docker-compose/docker-compose.infra.yml`):** содержит сервис `db` (`postgres:17`) в внешней сети `teachloom_network`. Запускается командой `make infra` с `--env-file .docker-compose/.env` (в `.docker-compose/.env.example` сейчас `POSTGRES_*` и `EXPOSE_DB_PORT`).
- **Frontend (`services/frontend`):** Next.js 16 (App Router, `output: "standalone"`), React 19, TypeScript 6, Ant Design 6, Zod 4, Vitest, без Tailwind. В `ProjectsTable.tsx` колонка «Наименование» — ссылка-заглушка, колонка «Действия» — две `IconButton` «Доступы» и «Поделиться». `ProjectDetailDrawer.tsx` использует `Drawer` (`placement="right"`, `size="50%"`, `destroyOnHidden`) и `KNOWN_PROJECT_KEYS` для фильтрации дополнительных полей.

## Goals / Non-Goals

**Goals:**
- Обеспечить доступ преподавателя к презентациям **без зависимости от соотношения доменов** двух URL (без `AUTH_COOKIE_DOMAIN`), чтобы решение работало одинаково для разных корневых доменов, поддоменов, одного домена с разными путями и разных портов/IP.
- Исключить утечку доступа при копировании ссылки преподавателя (из таблицы или из адресной строки браузера) — у ученика такая ссылка открывает страницу отказа `401`.
- Сосредоточить ответственность за `PRESENTATIONS_BASE_URL` и построение всех URL презентаций исключительно в backend (смена URL без пересборки frontend и без миграции БД).
- Хранить истёкшие ссылки учеников в PostgreSQL для истории, но **не отображать** их в UI и не возвращать из `GET /projects/{project_name}/accesses`.
- Развернуть `presentations-nginx` прямо в `.docker-compose/docker-compose.infra.yml` (поднимается через `make infra` без изменения `Makefile`) с автономной HTML-страницей `401` на русском языке.
- Строго соблюсти все архитектурные инварианты `project-pipeline/SKILL.md`, `agents/quality_gate.md` и `frontend/SKILL.md`.

**Non-Goals:**
- `AUTH_COOKIE_DOMAIN` и разделение cookie `access_token`/`refresh_token` между доменами.
- Учётные записи и пароли учеников, роли/RBAC, HTTP `403`, аналитика просмотров.
- Страница отказа внутри Next.js (чтобы не раскрывать ученикам URL TeachLoom и не усложнять `AuthGate` — см. Решение 5).
- Редактирование существующих доступов (`PUT`/`PATCH` запрещены), ограничение по IP/числу открытий, мягкое удаление (`soft_delete`) при явном отзыве.
- Изменение `.docker-compose/docker-compose.backend.yml`, `.docker-compose/docker-compose.frontend.yml`, `services/frontend/Dockerfile`, `Makefile`, `services/backend/Makefile` и файлов `005-teacher-access-system`.

## Decisions

### 1. Доменно-независимый вход преподавателя (одноразовый exchange-тикет)
- **Решение:** в production оба URL размещаются на **разных поддоменах одного корневого домена** без префикса пути (например, `app.domain.ru` и `slides.domain.ru`). По согласованию с пользователем сохраняется схема с одноразовым короткоживущим тикетом и host-only cookie (без `AUTH_COOKIE_DOMAIN` и без ротации `access_token` в `nginx`) — она полностью подходит для разных поддоменов, не расшаривает cookie на корневой домен и одинаково работает локально на `localhost`/разных портах:
  1. В таблице проектов ссылка имеет чистый `href={record.presentation_url}` (`<PRESENTATIONS_BASE_URL>/<encoded_project_name>/`).
  2. При обычном левом клике frontend синхронно открывает пустую вкладку `window.open("about:blank", "_blank")` (обход блокировщика всплывающих окон), вызывает `POST /projects/{project_name}/teacher-entry` (через `apiFetch` с `credentials: "include"` и авто-refresh при `401`).
  3. Backend проверяет существование проекта (`ProjectsReaderProtocol`):
     - если защита преподавателя **отключена** → возвращает `{"url": "<PRESENTATIONS_BASE_URL>/<encoded_project_name>/"}` без создания тикета;
     - если защита **включена** → генерирует `raw_ticket = secrets.token_urlsafe(32)`, сохраняет в `teacher_entry_tickets` только SHA-256 хеш (`ticket_hash`, `project_name`, `expires_at = now + TEACHER_TICKET_TTL_SECONDS`, по умолчанию `60` сек), удаляет устаревшие тикеты (`expires_at <= now`) и возвращает `{"url": "<PRESENTATIONS_BASE_URL>/_auth/teacher?ticket=<raw_ticket>"}`.
  4. Frontend переводит открытую вкладку на `result.url` (сбросив `opener = null`); при ошибке закрывает пустую вкладку.
  5. `presentations-nginx` на `location = /_auth/teacher` проксирует запрос на `GET /teacher-entry/exchange$is_args$args` backend.
  6. Backend атомарно погашает тикет (`UPDATE teacher_entry_tickets SET used_at = :now WHERE ticket_hash = :hash AND used_at IS NULL AND expires_at > :now RETURNING project_name`). Если строка не найдена → `UnauthorizedError` (`401`). Иначе выпускает stateless JWT `tl_teacher_session` (`sub="teacher"`, `token_type="presentations_teacher"`, TTL = `REFRESH_TOKEN_EXPIRES_IN_DAYS`, по умолчанию 7 дней), выставляет **host-only** cookie `tl_teacher_session` (`HttpOnly`, `SameSite=Lax`, `Secure=is_secure_cookie()`, `Path=/`, `Max-Age=...`) и возвращает `302 Found` с `Location: /<encoded_project_name>/` и `Cache-Control: no-store`.
- **Почему `project_name` хранится в тикете, а не в query `?next=`:** полностью исключает open redirect.
- **Почему `POST` + тикет в БД:**
  - нет мутаций БД на `GET`;
  - строгая одноразовость (в отличие от stateless JWT-тикета);
  - работает на нескольких воркерах backend;
  - адресная строка браузера сразу очищается до `/<project_name>/` — скопированная ссылка не открывается у ученика;
  - в `verify` исчезает необходимость в ротации двух JWT и кастомных заголовках `X-Set-*` — `nginx` пробрасывает максимум одну cookie через стандартный `$upstream_http_set_cookie`.
- **Расширение `005` (минимальное):** в `SecurityProtocol`/`JwtSecurity` добавить `create_presentations_token(subject: str) -> str` (переиспользует `_create_token` с `refresh_token_ttl` и `token_type="presentations_teacher"`); в `AuthService` добавить `issue_presentations_token() -> str` и `verify_presentations_token(token: str | None) -> bool` (возвращает `True` при отключённой защите или валидном `presentations_teacher` JWT); в `api/auth.py` открыть `is_secure_cookie()`.

### 2. Доступ ученика для вложенных ассетов (cookie с `Path=/<project_name>/`)
- **Решение:** ссылка ученика имеет вид `<PRESENTATIONS_BASE_URL>/<encoded_project_name>/?token=<token>`. При первом запросе с `?token=` `GET /project-accesses/verify` проверяет токен и выставляет **host-only** cookie `tl_project_access=<token>` с `HttpOnly`, `SameSite=Lax`, `Secure=is_secure_cookie()`, `Path=/<encoded_project_name>/`, `Max-Age=<остаток секунд>` (для бессрочного — `31536000`, 365 дней). Все последующие `css/`, `js/`, `assets/` внутри каталога автоматически отправляют эту cookie; разные открытые проекты не конфликтуют.
- **Истёкшие доступы:** в таблице `project_accesses` истёкшие записи **остаются для истории** (без автоочистки). `GET /projects/{project_name}/accesses` фильтрует строго активные записи: `WHERE project_name = :name AND (expires_at IS NULL OR expires_at > :now) ORDER BY created_at DESC`.

### 3. Ответственность backend за URL презентаций
- **Решение:** добавить `ProjectAccessSettings(BaseSettings)` в `services/backend/src/settings.py`:
  - `presentations_base_url: str = Field(default="http://127.0.0.1:8480", alias="PRESENTATIONS_BASE_URL")` — валидируется через `urllib.parse.urlsplit` (`http`/`https`, непустой `netloc`), обрезаются завершающие `/`.
  - `teacher_ticket_ttl_seconds: int = Field(default=60, alias="TEACHER_TICKET_TTL_SECONDS", ge=10, le=600)`.
- `ProjectCard` получает каноническое поле `presentation_url` (`<base>/<quote(project_name, safe='')>/`), вычисляемое в `ProjectsService` (перезаписывает одноимённый ключ из `meta.json` аналогично `project_name`). В `ProjectDetailDrawer.tsx` `presentation_url` добавляется в `KNOWN_PROJECT_KEYS`.
- `ProjectAccessResponse` возвращает готовое поле `url` (`<base>/<quote(project_name, safe='')>/?token=<token>`) без отдельного сырого поля `token`. В БД по-прежнему хранится только `token` (восстановимый для повторного копирования, `secrets.token_urlsafe(32)`), поэтому смена `PRESENTATIONS_BASE_URL` в `.env` обновляет ссылки всех существующих записей сразу после перезапуска backend.
- Frontend не имеет `NEXT_PUBLIC_PRESENTATIONS_BASE_URL` и не склеивает URL.

### 4. Схема БД (SQLAlchemy Core + Alembic)
Одна миграция `services/backend/src/migration/versions/20261218_0002_project_accesses.py` (`down_revision = "20261217_0001"`):
- **`project_accesses` (`models/project_accesses.py`):**
  - `id`: `UUID` PK (`uuid_pk()`)
  - `project_name`: `String(255)`, `nullable=False`, `index=True`
  - `name`: `String(255)`, `nullable=True`
  - `token`: `String(128)`, `nullable=False`, `unique=True`, `index=True`
  - `expires_at`: `DateTime(timezone=True)`, `nullable=True`, `index=True` (`NULL` = бессрочно)
  - `created_at`, `updated_at`: `timestamp_columns()`
- **`teacher_entry_tickets` (`models/teacher_entry_tickets.py`):**
  - `id`: `UUID` PK (`uuid_pk()`)
  - `ticket_hash`: `String(64)`, `nullable=False`, `unique=True`, `index=True` (SHA-256 hex)
  - `project_name`: `String(255)`, `nullable=False`
  - `expires_at`: `DateTime(timezone=True)`, `nullable=False`, `index=True`
  - `used_at`: `DateTime(timezone=True)`, `nullable=True`
  - `created_at`, `updated_at`: `timestamp_columns()`
- Без `Text` и без доменных `CheckConstraint` в metadata (инвариант `quality_gate.md`).

### 5. `presentations-nginx` в `docker-compose.infra.yml` и страница `401`
- **Сервис в `.docker-compose/docker-compose.infra.yml`:**
  - `presentations-nginx` (`image: nginx:1.27-alpine`, `container_name: teachloom-presentations-nginx`, `restart: always`, сеть `teachloom_network`).
  - `ports: ["${EXPOSE_PRESENTATIONS_PORT:-8480}:80"]`.
  - Монтирования:
    - `./nginx/presentations.conf:/etc/nginx/conf.d/default.conf:ro`
    - `./nginx/401.html:/usr/share/nginx/html/401.html:ro`
    - `type: bind`, `source: ${PROJECTS_PATH:-/srv/PresentationMaster/output}`, `target: /srv/presentations`, `read_only: true`, `create_host_path: false`.
  - В `.docker-compose/.env.example` добавляются `EXPOSE_PRESENTATIONS_PORT=8480` и `PROJECTS_PATH=/srv/PresentationMaster/output`.
- **Конфиг `.docker-compose/nginx/presentations.conf`:**
  - `resolver 127.0.0.11 valid=10s ipv6=off;` + `set $backend_upstream "teachloom-backend-service:8000";` — чтобы `make infra` успешно стартовал **до** `make be` (без падения `host not found in upstream`).
  - `autoindex off;` и `absolute_redirect off;`.
  - Блокировки `404`: `location = /`, `location = /index.html`, `location ~* /meta\.json$`, `location ~ /\.`.
  - `location = /_errors/401.html { internal; root /usr/share/nginx/html; try_files /401.html =401; add_header Cache-Control "no-store" always; }`
  - `location = /_auth/verify { internal; set $backend_upstream "teachloom-backend-service:8000"; proxy_pass http://$backend_upstream/project-accesses/verify; proxy_pass_request_body off; proxy_set_header Content-Length ""; proxy_set_header X-Original-URI $request_uri; proxy_set_header Cookie $http_cookie; }`
  - `location = /_auth/teacher { set $backend_upstream "teachloom-backend-service:8000"; proxy_pass http://$backend_upstream/teacher-entry/exchange$is_args$args; proxy_pass_request_body off; proxy_set_header Content-Length ""; proxy_redirect off; proxy_intercept_errors on; error_page 400 401 =401 /_errors/401.html; }`
  - `location ~ ^/([^/]+)$ { return 302 /$1/$is_args$args; }`
  - `location / { auth_request /_auth/verify; auth_request_set $project_access_cookie $upstream_http_set_cookie; add_header Set-Cookie $project_access_cookie always; add_header Cache-Control "private, no-store" always; error_page 401 /_errors/401.html; root /srv/presentations; index index.html; try_files $uri $uri/ =404; }`
- **Почему страница `401` — автономный статический HTML в `nginx`, а не маршрут Next.js:**
  - сохраняет честный HTTP-статус `401` и не меняет URL в адресной строке;
  - не раскрывает ученикам домен/URL самого TeachLoom;
  - не зависит от `AuthGate` и доступности API для браузера ученика;
  - оформляется в спокойной адаптивной эстетике TeachLoom (светлый фон, центрированная карточка, иконка замка, встроенный CSS без внешних шрифтов/CDN, корректное отображение на телефоне и ПК).
  - **Контент для ученика (без технического жаргона):** в видимом тексте запрещены коды и термины `401`, `Unauthorized`, `nginx`, `cookie`, `token`/`токен`. Структура страницы:
    - `<title>`: `Нет доступа к презентации`;
    - заголовок: `Нет доступа к презентации`;
    - краткое пояснение, что открыть материал по этой ссылке сейчас не получается, с понятными возможными причинами (срок действия ссылки закончился, преподаватель закрыл доступ или ссылка скопирована не полностью);
    - чёткое действие: `Обратитесь к преподавателю — он пришлёт новую ссылку для доступа.`
- **Внешний reverse proxy (production):** документируется в `docs/instructions/presentations-nginx.md` — проксирует отдельный поддомен презентаций (с HTTPS, без префикса пути) на `127.0.0.1:${EXPOSE_PRESENTATIONS_PORT}`; опционально оставляется короткая заметка о `proxy_cache` и `proxy_redirect` на случай префикса в будущем.

### 6. Маршруты, сервис-владелец и граф зависимостей backend

| Маршрут | Доступ | Сервис-владелец | Зависимости маршрута (DI) | Ответы OpenAPI |
|---|---|---|---|---|
| `GET /projects/{project_name}/accesses` | Защищённый | `ProjectAccessService.list_accesses` | `require_teacher_access`, `get_project_access_service` | `200, 400, 401, 404, 500` |
| `POST /projects/{project_name}/accesses` | Защищённый | `ProjectAccessService.create_access` | `require_teacher_access`, `get_project_access_service` | `200, 400, 401, 404, 500` |
| `DELETE /project-accesses/{access_id}` | Защищённый | `ProjectAccessService.delete_access` | `require_teacher_access`, `get_project_access_service` | `200, 400, 401, 404, 500` |
| `GET /project-accesses/verify` | Внутренний (nginx) | `ProjectAccessService.verify_access` | `get_project_access_service`, `get_auth_service` (только для `verify_presentations_token`), header `X-Original-URI`, cookie `tl_teacher_session`, `tl_project_access` | `200, 400, 401, 404, 500` |
| `POST /projects/{project_name}/teacher-entry` | Защищённый | `TeacherEntryService.create_entry` | `require_teacher_access`, `get_teacher_entry_service` | `200, 400, 401, 404, 500` |
| `GET /teacher-entry/exchange` | Через nginx `/_auth/teacher` | `TeacherEntryService.exchange_ticket` | `get_teacher_entry_service`, `get_auth_service` (только для `issue_presentations_token`), query `ticket` | `302, 400, 401, 404, 500` |

- **Разделение ресурсов (`quality_gate.md`):**
  - `ProjectAccessService` зависит только от `ProjectAccessRepositoryProtocol`, `ProjectsReaderProtocol` и `presentations_base_url: str` (не зависит от `AuthService` или `TeacherEntryTicketRepositoryProtocol`).
  - `TeacherEntryService` зависит только от `TeacherEntryTicketRepositoryProtocol`, `ProjectsReaderProtocol`, `presentations_base_url: str`, `ticket_ttl_seconds: int`, `auth_enabled: bool`.
  - `ProjectsService` дополнительно получает только `presentations_base_url: str` (для `presentation_url`).
  - `GET /project-accesses/verify` регистрируется до `DELETE /project-accesses/{access_id}`.
- **Новые типы и обоснование (у всех Pydantic-моделей — русский docstring и `Field(default=..., description="...")`):**
  1. `ProjectAccessSettings` (`settings.py`, `BaseSettings`) — `PRESENTATIONS_BASE_URL` и `TEACHER_TICKET_TTL_SECONDS`.
  2. `project_accesses_table` (`models/project_accesses.py`) и `teacher_entry_tickets_table` (`models/teacher_entry_tickets.py`) — таблицы SQLAlchemy Core.
  3. `ProjectAccess` (`core/entities/project_access.py`, `Entity, TimeStampMixin`) — доменная сущность ссылки ученика.
  4. `TeacherEntryTicket` (`core/entities/teacher_entry_ticket.py`, `Entity, TimeStampMixin`) — доменная сущность одноразового тикета преподавателя.
  5. `ProjectAccessRepositoryProtocol` (`core/protocols/repositories/project_access_repository_protocol.py`, методы `list_active_by_project_name`, `get_by_token`) и `ProjectAccessRepository` (`repositories/project_access_repository.py`).
  6. `TeacherEntryTicketRepositoryProtocol` (`core/protocols/repositories/teacher_entry_ticket_repository_protocol.py`, методы `consume_by_hash`, `delete_expired`) и `TeacherEntryTicketRepository` (`repositories/teacher_entry_ticket_repository.py`).
  7. `ProjectAccessService` (`core/services/project_access_service.py`) и `TeacherEntryService` (`core/services/teacher_entry_service.py`).
  8. `CreateProjectAccessRequest`, `ProjectAccessResponse`, `ProjectAccessActionResponse` (`core/schemas/api/project_accesses.py`, `BaseSchema`) — DTO ресурса `project_accesses` (без смешения с `auth`).
  9. `TeacherEntryResponse` (`core/schemas/api/teacher_entry.py`, `BaseSchema`, поле `url: str`) — DTO ресурса `teacher_entry`.
  10. `ProjectAccessCookieGrant` (`core/schemas/projections/project_accesses.py`, `BaseSchema`, поля `token`, `project_name`, `max_age`) — внутренняя проекция для установки cookie `tl_project_access` без попадания в OpenAPI.
- Новые классы исключений не вводятся (`ClientError` → `400`, `NotFoundError` → `404`, `UnauthorizedError` → `401`).

### 7. Архитектура Frontend
- `src/types/api/projects.ts`: добавить `presentation_url: string` в `ProjectCardDto`.
- `src/types/api/projectAccess.ts`: `export type` (`CreateProjectAccessRequestDto`, `ProjectAccessDto`, `ProjectAccessActionDto`, `TeacherEntryResponseDto`).
- `src/features/projects/services/projects.ts`: добавить `presentation_url: z.string()` в `ProjectCardSchema`.
- `src/features/projects/services/projectAccess.ts`: `listProjectAccesses`, `createProjectAccess`, `deleteProjectAccess`, `createTeacherEntry` (через `apiFetch`, Zod `satisfies z.ZodType<Dto>`).
- `src/features/projects/hooks/useProjectAccesses.ts`: загрузка активных доступов с защитой от устаревших ответов, `createAccess`, `deleteAccess`.
- `src/features/projects/ui/ShareProjectModal.tsx`: Ant Design `Modal` (`destroyOnHidden`), 2 шага, `Input` (наименование), `InputNumber` (часы, `min={1}`, `max={87600}`, `precision={0}`), 7 ярлыков (`2`, `24`, `48`, `168`, `336`, `720`, `null`), на шаге 2 `Input readOnly` с готовым `url` и кнопка копирования (`navigator.clipboard.writeText` + fallback через `textarea` и `App.useApp().message`).
- `src/features/projects/ui/ProjectAccessesDrawer.tsx`: Ant Design `Drawer` (`placement="right"`, `size="50%"`, `destroyOnHidden`), 4 колонки («Наименование», «Выдан», «Действителен до», «Действия»), без тега «Истёк» (приходят только активные), `Intl.DateTimeFormat("ru-RU", ...)`, `IconButton` «Скопировать ссылку» и `danger` `IconButton` «Удалить» с `App.useApp().modal.confirm`.
- `src/features/projects/ui/ProjectsTable.tsx`, `ProjectsScreen.tsx`, `ProjectDetailDrawer.tsx`:
  - ссылка «Наименование» имеет `href={record.presentation_url}`, `target="_blank"`, `rel="noopener noreferrer"`; обычный клик запускает `createTeacherEntry` с синхронным `window.open("about:blank", "_blank")`; модифицированный клик (Ctrl/Cmd/средняя кнопка) работает нативно по `href`.
  - при открытии `ProjectAccessesDrawer` закрывается `ProjectDetailDrawer` (и наоборот).
  - в `ProjectDetailDrawer.tsx` `presentation_url` добавляется в `KNOWN_PROJECT_KEYS`.

## Risks / Trade-offs

- **[Зависимость от `005-teacher-access-system`]** → Реализация `006` стартует строго после `PASS` от `quality_gate` по `005`.
- **[Stateless `tl_teacher_session` при выходе преподавателя]** → Поскольку `tl_teacher_session` живёт на origin презентаций и является stateless JWT (согласовано с `005`), `POST /auth/logout` на origin TeachLoom не удаляет эту cookie на другом домене — она действует до истечения TTL (по умолчанию 7 дней). *Mitigation:* риск принят пользователем (вариант 1 — stateless JWT на 7 дней без записи в БД, для работы преимущественно с личных устройств).
- **[Блокировщик всплывающих окон]** → Синхронный `window.open("about:blank", "_blank")` в `onClick` обычно разрешён браузерами, но при жёстких расширениях может вернуть `null`. *Mitigation:* при `popup === null` показывается понятное предупреждение с просьбой разрешить всплывающие окна.
- **[Средний клик / Ctrl+click до первого открытия]** → Открывает чистый `presentation_url` без тикета; если `tl_teacher_session` ещё не установлена, откроется `401.html`. *Mitigation:* после первого обычного клика cookie действует на все проекты 7 дней, и средний клик работает.
- **[Нагрузка `auth_request` на 130+ ассетах]** → Для преподавателя `verify` проверяет только подпись stateless JWT (без обращения к БД); для ученика — поиск по уникальному индексу `token` в PostgreSQL. *Mitigation:* для личного проекта достаточно; в `presentations-nginx.md` описан опциональный `proxy_cache` на 10–30 сек.
- **[Дублирование `PROJECTS_PATH` в двух `.env`]** → `make infra` читает `.docker-compose/.env`, `make be` — `services/backend/.env`. *Mitigation:* явное предупреждение в `.docker-compose/.env.example` и `docs/instructions/presentations-nginx.md`.
- **[Clipboard API вне secure context]** → По HTTP на не-localhost `navigator.clipboard` может отсутствовать. *Mitigation:* fallback через скрытый `textarea` + `document.execCommand("copy")` и `readOnly` поле в модальном окне.

## Migration Plan

1. Дождаться `PASS` от `quality_gate` по `005-teacher-access-system`.
2. Применить изменения backend, задать `PRESENTATIONS_BASE_URL` в `services/backend/.env` (для локальной проверки подходит дефолт `http://127.0.0.1:8480`), выполнить `make be-migrate`, пересобрать `make be-build && make be`.
3. Добавить `EXPOSE_PRESENTATIONS_PORT` и `PROJECTS_PATH` в `.docker-compose/.env` (при необходимости; по умолчанию `8480` и `/srv/PresentationMaster/output`), выполнить `make infra`.
4. Применить изменения frontend, пересобрать `make fe-build && make fe`.
5. На production-сервере настроить внешний reverse proxy (HTTPS) на `127.0.0.1:${EXPOSE_PRESENTATIONS_PORT}` по `docs/instructions/presentations-nginx.md`.
6. **Откат:** `alembic downgrade 20261217_0001`, остановить/убрать `presentations-nginx` из `docker-compose.infra.yml`, откатить код backend/frontend.

## Open Questions

Открытых вопросов нет — все решения согласованы с пользователем:

1. **Домены:** разные поддомены одного корневого домена без префикса пути (например, `app.domain.ru` и `slides.domain.ru`); используется одноразовый exchange-тикет и host-only cookie (без `AUTH_COOKIE_DOMAIN`).
2. **Сессия преподавателя на презентациях (`tl_teacher_session`):** принят вариант 1 — stateless JWT на 7 дней (`REFRESH_TOKEN_EXPIRES_IN_DAYS`) без записи в БД и без мгновенного отзыва при выходе в TeachLoom.
3. **Страница отказа `401`:** автономная адаптивная статическая HTML-страница `.docker-compose/nginx/401.html` в `presentations-nginx` с понятным текстом для учеников без технического жаргона и без URL TeachLoom.
