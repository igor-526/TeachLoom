# Design

## Context

Мотивация — в `proposal.md` (`Why`), требования — в spec deltas этого change. Решения опираются на согласованную постановку `docs/tasks/009_access_analytics.md` и следующий фактический baseline (HEAD `14b0cde`, 2026-12-21):

- **nginx (Docker).** `.docker-compose/nginx/presentations.conf` (`nginx:1.27-alpine`, модули `http_auth_request`, `http_sub`, `http_gzip_static` собраны) — один `server` без директив уровня `http`; `location /` делает `auth_request /_auth/verify`, `/_auth/verify` проксирует на `teachloom-backend-service:8000/project-accesses/verify` с полным `$http_cookie` и без кэша; `/_errors/401.html` берётся из `/usr/share/nginx/html/401.html` (монтируется в `.docker-compose/docker-compose.infra.yml`). `/var/cache/nginx` существует в образе. `gzip_static` нигде не включён.
- **nginx (прод).** Конфигурация системного nginx в репозитории отсутствует; `docs/instructions/deploy.md` лишь описывает файл `/etc/nginx/sites-available/<prefix>.conf` на инстанс и страницу `/var/www/teachloom/401.html`. `docs/instructions/presentations-nginx.md` утверждает, что кэш выключен, «чтобы отзыв доступа действовал мгновенно» — это и есть исправляемое место документации.
- **Backend.** `ProjectAccessService` (`core/services/project_access_service.py`) владеет ссылками: `list_accesses`, `create_access`, `delete_access` (физическое удаление через `AbstractRepository.delete`) и `verify_access` (разбор `X-Original-URI`, токен/cookie, возвращает `ProjectAccessCookieGrant | None`). Маршрут `verify` в `api/project_accesses.py` сам вызывает `AuthService.verify_presentations_token` и ставит cookie. При отключённой парольной защите `verify_presentations_token` возвращает `True` для всех, поэтому ученик в этом режиме никогда не получает cookie `tl_project_access`. Таблица `project_accesses` (миграция `20261218_0002`) не имеет внешних ссылок. Настройки — `ProjectAccessSettings` в `settings.py` (без префикса env). Ошибки переводятся обработчиками `main.py` (`ClientError`→400, `UnauthorizedError`→401 с `no-store`, `NotFoundError`→404, `RequestValidationError`→400, прочее→500), `422` вырезается из OpenAPI. Тест `tests/unit/test_model_descriptions.py` автоматически обходит все модели `core.entities` и `core.schemas`.
- **Frontend.** `ProjectAccessesDrawer.tsx` (кнопка «Удалить», текст «перестанет работать сразу после удаления»), хук `useProjectAccesses.deleteAccess`, сервис `deleteProjectAccess`; общий форматтер `src/lib/date.ts` (`formatDateTime`); `dayjs` уже импортируется напрямую в `src/ui/filters/*`; `react-is@19.3.1` уже есть в lockfile транзитивно; `recharts` не установлен (актуальная версия `3.11.3`, peer `react`/`react-dom`/`react-is` ^19 допускаются). В `src/test/setup.ts` уже есть заглушка `ResizeObserver`.
- **Разметка презентаций (проверено в Проходе 2).** Во всех 5 проектах `PROJECTS_PATH` (`/srv/PresentationMaster/output`) единственный HTML — `index.html` (402–903 байта, у четырёх UTF-8 BOM). Ни в одном нет `<head>`, `</head>`, `<body>`, `</body>` (HTML5 их опускает), `</html>` встречается ровно один раз, в нижнем регистре, последним тегом; предсжатых `.gz`/`.br` нет. Корневой `index.html` каталога nginx не отдаёт (`location = /index.html` → `404`).
- **Транзакции HTTP-запросов (проверено в Проходе 3).** `utils/database.py:get_session` — async-генератор: `yield session`, затем `commit`, при исключении `rollback`; подключается как `Depends(get_session)` в трёх фабриках `depends/repositories.py`. В установленном FastAPI `0.168.2` (Starlette `1.10.0`, `uv.lock`) генераторная зависимость без явного `scope` получает scope `"request"` (`dependencies/models.py:_get_computed_scope`) и регистрируется в `request_stack`, который закрывается **после** `await response(scope, receive, send)` (`routing.py`, `request_response`); `scope="function"` регистрирует её в `function_stack`, закрываемом сразу после обработчика маршрута и **до** отправки ответа (docstring параметра `scope` в `param_functions.Depends`). Ключ кэша зависимости включает scope. Следствие, измеренное backend в smoke Прохода 2: вход по `?token=` сразу после создания ссылки → `401` в 3 из 5 попыток (с паузой 0,3 с — без ошибок), второй пинг сразу после первого создаёт лишнюю сессию в 1 из 12 пар. Фоновых задач и `StreamingResponse`, которым нужна сессия после ответа, в `src` нет.
- **Окружение.** Локально запущены `teachloom-presentations-nginx`, `teachloom-backend-service`, `teachloom-frontend-service`, `teachloom-db`; в `services/backend/.env` парольная защита включена (проверено только наличие непустого значения, без вывода).

Ограничения проекта (из `project-pipeline`): бизнес-логика только в `core/services`; DTO — в модуле своего ресурса `core/schemas/api/<ресурс>.py`; проекции — в `core/schemas/projections/` с импортом из `core.schemas`; протоколы `*Protocol` в `*_protocol.py`, сервисы `*Service` в `*_service.py`, репозитории `*_repository.py` с SQL только внутри; строковые колонки `String(len)`; Pydantic-модели с русскими docstring и `Field(..., description=...)`; ошибки — только строковый `detail`, без `422`, без `PUT`/`PATCH`; новые переменные — только в `services/backend/.env(.example)`, без `environment:` в compose; оба `Makefile` не меняются.

## Goals / Non-Goals

**Goals:**
- Одна проверка доступа на ключ «проект + cookie» за ≤5 минут при неизменной логике решения backend.
- Учёт сессий просмотра без изменения файлов презентаций и без новых внешних сервисов.
- Сохранение истории: ссылки больше не удаляются физически, сессии хранятся бессрочно.
- Измеримая проверка: unit/in-process тесты, `nginx -t`, smoke через реальный nginx.

**Non-Goals:**
- Мгновенная инвалидация кэша nginx при отзыве (задержка до 5 минут принята пользователем).
- Номер слайда, события внутри презентации, агрегаты/отчёты кроме диаграммы Ганта, экспорт статистики.
- Автоочистка сессий, удаление ссылок, восстановление отозванных ссылок.
- Учёт визитов преподавателя и учёт при отключённой парольной защите (см. решение 6).
- Автоматизация применения nginx-конфигурации на проде (остаётся ручной по инструкции, как и сейчас).
- Изменение `GET /projects`, `ProjectsReader`, `401.html`, `.docker-compose/docker-compose.backend.yml`.

## Decisions

### 1. Кэш `/_auth/verify` в nginx

Директивы уровня `http` размещаются в начале `.docker-compose/nginx/presentations.conf` (файл подключается в `http {}` через `conf.d/default.conf`):

```nginx
proxy_cache_path /var/cache/nginx/tl_auth levels=1:2 keys_zone=tl_auth:10m max_size=64m inactive=10m use_temp_path=off;
limit_req_zone $binary_remote_addr zone=tl_ping:10m rate=60r/m;

map $request_uri $tl_project {
    "~^/(?<tl_project_segment>[^/?]+)" $tl_project_segment;
    default "";
}

map $request_uri $tl_has_token {
    "~[?&]token=" 1;
    default 0;
}
```

`location = /_auth/verify` дополняется:

```nginx
proxy_set_header Cookie "tl_project_access=$cookie_tl_project_access; tl_teacher_session=$cookie_tl_teacher_session";
proxy_cache tl_auth;
proxy_cache_key "$tl_project|$cookie_tl_project_access|$cookie_tl_teacher_session";
proxy_cache_valid 200 5m;
proxy_cache_bypass $tl_has_token;
proxy_no_cache $tl_has_token;
proxy_cache_lock on;
proxy_cache_lock_timeout 5s;
```

- **Ключ** — первый сегмент `$request_uri` (в подзапросе `auth_request` это исходный URI клиента, как и для текущего `X-Original-URI`) и значения двух cookie, а не весь `Cookie`. Разные кодировки одного имени проекта дают лишь лишние промахи, не ложные попадания.
- **В backend передаются только эти две cookie** в нормализованном виде: решение backend зависит ровно от компонентов ключа, поэтому дубли одноимённых cookie или посторонние cookie не могут закэшировать решение под чужим ключом.
- **Только `200`:** `proxy_cache_valid` задан лишь для `200`; ответ `401` содержит `Cache-Control: no-store` и не содержит `X-Accel-Expires` (решение 2), поэтому не кэшируется ни по директиве, ни по заголовкам.
- **`?token=`:** `proxy_cache_bypass`/`proxy_no_cache` по `$tl_has_token` — запрос не читает и не пишет кэш; дополнительно nginx не кэширует ответы с `Set-Cookie`, а backend отдаёт `X-Accel-Expires: 0`.
- **Срок:** `X-Accel-Expires` имеет приоритет над `proxy_cache_valid` и над `Cache-Control: no-store` ответа backend, поэтому временная ссылка не живёт в кэше дольше своего срока, а клиентский `Cache-Control` ответа `verify` не меняется (заголовки подзапроса клиенту не уходят).
- **`proxy_cache_lock`** — первая загрузка страницы с десятками ассетов даёт один запрос к backend на ключ.
- **Диагностика:** в `location /` добавляются `auth_request_set $tl_auth_cache $upstream_cache_status;` и `add_header X-TL-Auth-Cache $tl_auth_cache always;` — значение `MISS`/`HIT`/`BYPASS`/`EXPIRED` нужно smoke для измеримой проверки кэша и не раскрывает данных.
- **Каталог кэша** создаётся nginx при старте (мастер-процесс под root выставляет владельца воркеров); том не нужен, кэш эфемерен и теряется при пересоздании контейнера — это безопасно.

Альтернативы: кэш в backend (in-memory/Redis) — отклонён постановкой и не снимает сетевой hop; `auth_request` без кэша, но с индексом — нагрузка остаётся пропорциональна числу ассетов; ключ по `$http_cookie` целиком — ломается посторонними cookie (явно запрещено постановкой).

### 2. `X-Accel-Expires` и отзыв в `ProjectAccessService`

- `verify_access` возвращает новую проекцию `ProjectAccessVerification` (`cookie_grant: ProjectAccessCookieGrant | None`, `cache_ttl_seconds: int`). Константа модуля `VERIFY_CACHE_MAX_SECONDS = 300`. Расчёт: преподаватель → `300`; `?token=` → grant и `0`; cookie бессрочной ссылки → `300`; cookie временной → `min(300, int((expires_at - now).total_seconds()))` (отбрасывание дробной части гарантирует, что кэш не переживёт ссылку; значение `0` выключает кэширование). Маршрут `verify` выставляет `response.headers["X-Accel-Expires"] = str(result.cache_ttl_seconds)` только в успешном ответе; путь `401` идёт через обработчик исключений и заголовка не получает.
- `_parse_original_uri` дополнительно отклоняет проект `RESERVED_PROJECT_NAME = "_tl"` (`401`) до проверки преподавателя — защита в глубину к `404` nginx.
- Проверка сегмента пути (пустой, `.`/`..`, начинается с `.`, содержит `/`, `\`, `\0`) выносится в публичную функцию модуля `is_forbidden_path_segment(decoded: str) -> bool`, а проверка имени проекта (`ClientError` «Недопустимое имя проекта») — в `ensure_valid_project_name(project_name: str) -> None`; обе переиспользуются `AccessSessionService` через `from .project_access_service import ...` без копирования правил. Сервисные методы `ProjectAccessService` их тоже используют, поведение существующих маршрутов не меняется.
- `delete_access` переименовывается в `revoke_access(access_id)`: `get_by_id`; если записи нет или `expires_at is not None and expires_at <= now` → `NotFoundError(ACCESS_NOT_FOUND_DETAIL)`; иначе `expires_at = now` и `repository.update(entity)` (базовый `update` также проставляет `updated_at`). Маршрут остаётся `DELETE /project-accesses/{access_id}` → `200 {"status": "ok"}`; физическое удаление в сервисах больше не вызывается. Миграция для отзыва не нужна.

Альтернативы: флаг `revoked_at` — отклонён постановкой («выставляют дату истечения»), а истёкшие уже скрыты из списка и отклоняются проверкой; добавление `cache_ttl_seconds` в `ProjectAccessCookieGrant` — невозможно для веток без cookie (преподаватель/cookie ученика), где grant равен `None`.

### 3. Скрипт heartbeat и его внедрение

- Файл `.docker-compose/nginx/heartbeat.js` монтируется read-only рядом с `401.html` (`/usr/share/nginx/html/heartbeat.js`); прод — `/var/www/teachloom/heartbeat.js`.
- Локации:

```nginx
location = /_tl/heartbeat.js {
    root /usr/share/nginx/html;
    try_files /heartbeat.js =404;
    add_header Cache-Control "public, max-age=3600" always;
}
location = /_tl { return 404; }
location ^~ /_tl/ { return 404; }
```

  Точное совпадение имеет приоритет над `^~ /_tl/`; `^~` останавливает поиск regex, поэтому `/_tl/_tl/ping` и `/_tl/index.html` получают `404`, а не попадают в ping/redirect/`location /`.
- В `location /` добавляются `gzip_static off;`, `sub_filter '</html>' '<script src="/_tl/heartbeat.js" defer></script></html>';` и `sub_filter_once on;` — ровно одно правило `sub_filter`. Точка вставки — закрывающий `</html>` (решение Прохода 2): это единственный закрывающий тег, который есть во всех реальных презентациях, тогда как `</body>` и `</head>` PresentationMaster опускает. Это уточняет букву постановки («перед `</body>`», `docs/tasks/009_access_analytics.md`), не меняя её цели — подключить скрипт без правки презентаций; для ученика и преподавателя поведение то же. `sub_filter` сопоставляет строку без учёта регистра (`</HTML>` тоже покрыт; в ответе он заменяется на `</html>`, что для HTML безразлично), `sub_filter_once on` заменяет только первое вхождение. Скрипт перед `</html>` парсер помещает в `body` (в том числе после явного `</body>` — это допустимая parse error с тем же результатом); внешний скрипт с `defer` выполняется после разбора документа независимо от места тега. `sub_filter_types` по умолчанию `text/html`, поэтому css/js/изображения не трогаются. `/_errors/401.html` обслуживается своей локацией без `sub_filter`.
- Поведение скрипта (IIFE без зависимостей, ES2017):
  - выход, если `window.top !== window` (обёрнуто в `try`, исключение тоже считается фреймом) или уже установлен флаг `window.__tlHeartbeat`;
  - URL пинга: `"/" + location.pathname.split("/")[1] + "/_tl/ping"` (сегмент берётся в исходной URL-кодировке);
  - `fetch(url, { method: "POST", credentials: "same-origin", cache: "no-store", keepalive: true })` без тела;
  - при видимой вкладке — пинг сразу и `setInterval` на `60_000` мс; `visibilitychange` → `hidden` очищает интервал, → `visible` пингует сразу и перезапускает интервал;
  - ответ `401` останавливает таймер и снимает обработчик видимости; любые другие ошибки и исключения `fetch` проглатываются без `console`.

Альтернативы: правка HTML презентаций — запрещена постановкой; `navigator.sendBeacon` — не позволяет прочитать `401` и остановиться; `sub_filter` перед `</body>` — не срабатывает ни на одной реальной презентации (тега нет); перед `</head>` — тега тоже нет; несколько правил `sub_filter` (`</body>` + `</html>`) — `sub_filter_once` действует на каждую строку отдельно, поэтому страница с обоими тегами получает два тега скрипта (проверено на `nginx:1.27.5`); вставка после `<!doctype html>` — скрипт оказывается до `<html>`, атрибуты `<html lang>` сливаются через parse error, а страница без doctype скрипт не получит; модуль `sub_filter` с регулярными выражениями в nginx отсутствует. Защита флагом `window.__tlHeartbeat` всё равно оставлена.

### 4. Проксирование пинга и `limit_req`

```nginx
location ~ ^/[^/]+/_tl/ping$ {
    limit_except POST { deny all; }
    limit_req zone=tl_ping burst=30 nodelay;
    limit_req_status 429;
    set $backend_upstream "teachloom-backend-service:8000";
    proxy_pass http://$backend_upstream/access-sessions/ping;
    proxy_pass_request_body off;
    proxy_set_header Content-Length "";
    proxy_set_header X-Original-URI $request_uri;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header User-Agent $http_user_agent;
    proxy_set_header Cookie $http_cookie;
}
```

- Локация объявляется первой среди regex-локаций; без `auth_request`, без `proxy_cache`, без `return` (запрет `auth_request` + `return 204` соблюдён: решение принимает backend).
- `limit_req` — 60 пингов/мин на IP с `burst=30`: при нормальной работе одна вкладка даёт 1 пинг/мин, а класс за одним NAT при одновременном открытии укладывается в burst. Превышение → `429`, скрипт его игнорирует. `limit_except` → `403` для не-`POST`.
- `X-Real-IP $remote_addr` перезаписывает любой заголовок клиента.

### 5. Модель данных и миграция

Таблица `access_sessions` (`models/access_sessions.py`, экспорт из `models/__init__.py`):

| Колонка | Тип | Примечание |
|---|---|---|
| `id` | `UUID` PK (`uuid_pk()`) | UUID сессии = значение cookie `tl_session` |
| `project_access_id` | `UUID`, `ForeignKey("project_accesses.id", ondelete="RESTRICT")`, not null | наименование берётся из ссылки |
| `started_at` | `DateTime(timezone=True)`, not null | UTC |
| `last_seen_at` | `DateTime(timezone=True)`, not null | UTC |
| `first_ip`, `last_ip` | `String(45)`, null | IPv4/IPv6 в текстовом виде |
| `user_agent` | `String(512)`, null | обрезается сервисом до 512 |
| `ping_count` | `Integer`, not null, `server_default=text("1")` | |

Индекс `ix_access_sessions_project_access_id_last_seen_at` по `(project_access_id, last_seen_at)` покрывает FK и выборку периода. `timestamp_columns()` не используются: `started_at`/`last_seen_at` — доменные времена, `updated_at` был бы дублем `last_seen_at`. Миграция `src/migration/versions/20261221_0003_access_sessions.py` (`revision = "20261221_0003"`, `down_revision = "20261218_0002"`): `create_table` + `create_index`; `downgrade` удаляет индекс и таблицу. `ondelete="RESTRICT"` фиксирует, что ссылки с историей не удаляются.

### 6. Приём пинга: `AccessSessionService.ping`

Маршрут `POST /access-sessions/ping` (`api/access_sessions.py`) получает из запроса через параметры FastAPI: `X-Original-URI` (`Header(alias="X-Original-URI")`), `X-Real-IP` (`Header(alias="X-Real-IP")`), `User-Agent` (`Header(alias="User-Agent")`), cookie `tl_teacher_session`, `tl_project_access`, `tl_session` (`Cookie()`). Как и в `verify`, маршрут вычисляет `is_teacher = auth_service.verify_presentations_token(tl_teacher_session)` и вызывает:

```python
grant = await service.ping(
    original_uri=x_original_uri,
    is_teacher=is_teacher,
    access_cookie=tl_project_access,
    session_cookie=tl_session,
    client_ip=x_real_ip,
    user_agent=user_agent,
)
```

Алгоритм сервиса:
1. Разобрать `original_uri`: путь из ровно трёх сегментов `[<project>, "_tl", "ping"]`, без scheme/netloc; `<project>` декодируется `unquote` и проверяется `is_forbidden_path_segment` и `!= RESERVED_PROJECT_NAME`; иначе `UnauthorizedError(ACCESS_DENIED_DETAIL)`.
2. `is_teacher` → вернуть `None` (без обращения к БД). При отключённой защите `is_teacher` истинно для всех, и сессии не пишутся: в этом режиме ученики и так не получают cookie ссылки, привязать сессию не к чему.
3. Нет `access_cookie` → `401`. `access_repository.get_by_token(access_cookie)`; нет записи, другой `project_name` или `expires_at <= now` → `401`.
4. IP: `ipaddress.ip_address(client_ip.strip())` → `str(...)`, иначе `None`. UA: `user_agent[:512]` или `None` для пустого.
5. `session_cookie` → `UUID(...)`, при ошибке считается отсутствующей. Если UUID есть — `session_repository.touch_active(session_id, access.id, active_since=now - ttl, now=now, ip=ip)`; `True` → вернуть `None` (cookie не переустанавливается).
6. Иначе создать `AccessSession(project_access_id=access.id, started_at=now, last_seen_at=now, first_ip=ip, last_ip=ip, user_agent=ua, ping_count=1)` с новым `uuid4` и вернуть проекцию `AccessSessionCookieGrant(session_id=..., project_name=project)`.

`touch_active` — один атомарный `UPDATE ... SET last_seen_at = :now, last_ip = coalesce(:ip, last_ip), ping_count = ping_count + 1 WHERE id = :id AND project_access_id = :aid AND last_seen_at > :active_since RETURNING id`: несколько вкладок не теряют инкременты, а протухшая/чужая сессия не продлевается (граница: последний пинг ровно TTL назад — уже новая сессия).

Маршрут при `grant is not None` ставит cookie: `response.set_cookie(key="tl_session", value=str(grant.session_id), httponly=True, secure=is_secure_cookie(), samesite="lax", path=f"/{quote(grant.project_name, safe='')}/")` — без `max_age` (cookie браузерной сессии; актуальность определяет серверный TTL) и без `Domain`. Всегда `Cache-Control: no-store`, ответ `AccessSessionPingResponse()` → `200 {"status": "ok"}`. Тело запроса не объявляется и не читается.

### 7. Список сессий: `AccessSessionService.list_project_sessions`

`GET /projects/{project_name}/access-sessions` с `dependencies=[Depends(require_teacher_access)]`, параметры `date_from: Annotated[datetime, Query(alias="from", description=...)]` и `date_to: Annotated[datetime, Query(alias="to", description=...)]` (обязательные; неразбираемое значение → `RequestValidationError` → `400`). Сервис:
1. `ensure_valid_project_name(project_name)` → `400`.
2. `date_from`/`date_to` без `tzinfo` → `ClientError("Укажите даты периода с часовым поясом")`; приводятся к UTC; `date_from >= date_to` → `ClientError("Начало периода должно быть раньше конца")`; `date_to - date_from > 366 дней` → `ClientError("Период не должен превышать 366 дней")`.
3. `access_repository.list_by_project_name(project_name)` — все ссылки проекта любого статуса, новые сверху. Пусто → `[]`. Наличие каталога проекта на диске не проверяется: история удалённого из `PROJECTS_PATH` проекта остаётся доступной, а неизвестное имя просто даёт `[]`.
4. `session_repository.list_by_access_ids_in_period(ids, date_from, date_to)` — `WHERE project_access_id IN (...) AND started_at < :to AND last_seen_at >= :from ORDER BY started_at, id` (пересечение с полуинтервалом `[from, to)`).
5. Группировка в порядке ссылок, строки без сессий пропускаются; `duration_seconds = int((last_seen_at - started_at).total_seconds())`; все даты `.astimezone(UTC)`.

Два запроса к двум репозиториям в одной сессии `get_session` (один request → одна `AsyncSession` через кэш зависимостей FastAPI) — без фасада и без join-проекции.

### 8. Новые типы и обоснование

| Тип | Файл | Почему не хватает существующих |
|---|---|---|
| `AccessSession` (Entity) | `core/entities/access_session.py` | новый ресурс/таблица; у `ProjectAccess` много сессий |
| `AccessSessionRepositoryProtocol` | `core/protocols/repositories/access_session_repository_protocol.py` | правило «у каждого репозитория — Protocol»; наследует `BaseRepositoryProtocol[AccessSession]`, добавляет `touch_active`, `list_by_access_ids_in_period` |
| `AccessSessionRepository` | `repositories/access_session_repository.py` | SQL нового ресурса только в его репозитории |
| `AccessSessionService` | `core/services/access_session_service.py` | владелец ресурса сессий; перенос в `ProjectAccessService` дал бы смешанный сервис двух ресурсов |
| `AccessSessionPingResponse` | `core/schemas/api/access_sessions.py` | форма как у `ProjectAccessActionResponse`, но DTO живёт в модуле своего ресурса (иначе смешение DTO) |
| `AccessSessionResponse`, `ProjectAccessSessionsResponse` | `core/schemas/api/access_sessions.py` | новых форм ответа нет среди существующих; `ProjectAccessResponse` содержит `url` с токеном, который в статистике не нужен и не должен утекать |
| `AccessSessionCookieGrant` (проекция) | `core/schemas/projections/access_sessions.py` | маршруту нужны UUID сессии и имя проекта для `Path`; `ProjectAccessCookieGrant` описывает токен ссылки и `max_age` другого ресурса |
| `ProjectAccessVerification` (проекция) | `core/schemas/projections/project_accesses.py` | `verify` должен вернуть grant и срок кэша, в т. ч. когда grant = `None` |

Не вводятся: новые исключения (хватает `ClientError`/`UnauthorizedError`/`NotFoundError`), новые `StrEnum`, новый класс настроек (поле добавляется в существующий `ProjectAccessSettings`), helper-модули запросов, фасады. Все модели — с русскими docstring и `Field(default=..., description="…")` (UTC и `null` поясняются); проекции экспортируются из `core/schemas/projections/__init__.py` и `core/schemas/__init__.py`, DTO — из `core/schemas/api/__init__.py`, Entity — из `core/entities/__init__.py`, протокол — из `core/protocols/repositories/__init__.py`, репозиторий — из `repositories/__init__.py`, сервис — из `core/services/__init__.py`.

Поля DTO:
- `AccessSessionResponse`: `id: UUID`, `started_at: datetime`, `last_seen_at: datetime`, `duration_seconds: int`, `first_ip: str | None`, `last_ip: str | None`, `user_agent: str | None`, `ping_count: int`.
- `ProjectAccessSessionsResponse`: `access_id: UUID`, `access_name: str | None`, `access_created_at: datetime`, `sessions: list[AccessSessionResponse]`.

### 9. Маршруты, сервисы-владельцы и зависимости

| Маршрут | Владелец операции | Зависимости маршрута |
|---|---|---|
| `GET /project-accesses/verify` | `ProjectAccessService.verify_access` | `get_project_access_service` (без изменений), `get_auth_service` |
| `DELETE /project-accesses/{access_id}` | `ProjectAccessService.revoke_access` | `require_teacher_access`, `get_project_access_service` |
| `POST /access-sessions/ping` | `AccessSessionService.ping` | `get_access_session_service`, `get_auth_service` (только флаг преподавателя) |
| `GET /projects/{project_name}/access-sessions` | `AccessSessionService.list_project_sessions` | `require_teacher_access`, `get_access_session_service` |

`get_access_session_service` (в `depends/services.py`) собирает только `AccessSessionRepositoryProtocol` (`get_access_session_repository` в `depends/repositories.py`, `Depends(get_session, scope="function")` — решение 15) и `ProjectAccessRepositoryProtocol` (существующий `get_project_access_repository`) — оба нужны обеим операциям; `ProjectsReaderProtocol` и `AuthService` в сервис не передаются. TTL — скаляр настроек `project_access_settings.access_session_ttl_minutes`, не узел DI. `AuthService` подключается только к маршруту пинга и (через `require_teacher_access`) к списку. Модульные алиасы `Annotated[..., Depends(...)]` не заводятся. Новый `ProjectAccessRepositoryProtocol.list_by_project_name(project_name)` (все статусы, `created_at DESC`) реализуется в `ProjectAccessRepository`.

### 10. Настройки и окружение

В `ProjectAccessSettings` добавляется `access_session_ttl_minutes: int = Field(default=30, alias="ACCESS_SESSION_TTL_MINUTES", ge=5, le=1440)` (нижняя граница 5 минут гарантирует запас к интервалу пинга 60 с). В `services/backend/.env.example` в блок доступа к презентациям добавляется `ACCESS_SESSION_TTL_MINUTES=30` с комментарием. `.docker-compose/docker-compose.backend.yml` не меняется. Локальный `services/backend/.env` исполнитель не меняет: значение по умолчанию совпадает.

### 11. Frontend

- Зависимости: `npm install recharts@^3.11.3 react-is@19.3.1` в `services/frontend` (`react-is` закрепляется явно под версию `react`, т. к. это peer `recharts`); `dayjs` уже используется напрямую.
- Типы `src/types/api/accessSession.ts`: `AccessSessionDto`, `ProjectAccessSessionsDto` (только `export type`).
- Сервис `src/features/projects/services/accessSessions.ts`: Zod-схемы `satisfies z.ZodType<...>`; `listAccessSessions(projectName, from: Date, to: Date, signal?)` → `apiFetch` на `/projects/${encodeURIComponent(projectName)}/access-sessions?from=...&to=...` (`toISOString()`), `parseOrThrow`; чистые функции `defaultStatisticsPeriod(now)` (начало дня `now − 6 дней` … начало следующего дня, локальный пояс), `periodFromDates(start, end)`, `formatSessionDuration(seconds)` (`< 60` → «меньше минуты», иначе «N ч M мин»/«M мин»), `accessRowLabel(row)` («Без названия (<formatDateTime(created_at)>)» для пустого `access_name`), `toGanttBars(rows)` (по элементу на сессию с ключом строки и `[startMs, endMs]`, где ширина не меньше 1 % периода для видимости).
- Хук `src/features/projects/hooks/useAccessSessions.ts`: состояние `{ rows, loading, error }`, перезагрузка при смене проекта/периода, `AbortController` и игнор устаревших ответов (по образцу `useProjectAccesses`), `reload`.
- UI:
  - `src/features/projects/ui/AccessStatisticsModal.tsx` — `Modal` (ширина ~960, `destroyOnHidden`), заголовок «Статистика: <проект>», `DatePicker.RangePicker` по датам (по умолчанию 7 дней), `Spin`, `Alert` с «Повторить», `Empty` «За выбранный период посещений нет», иначе диаграмма.
  - `src/features/projects/ui/AccessSessionsChart.tsx` — `recharts` `BarChart layout="vertical"`: ось Y — категории строк (`allowDuplicatedCategory={false}`, чтобы несколько сессий делили одну строку), ось X — `type="number"`, `domain=[fromMs, toMs]`, подписи через `formatDateTime`; `Bar` с диапазонным значением `[start, end]`; собственный `Tooltip` с наименованием, началом и концом (`formatDateTime`), длительностью (`formatSessionDuration`), IP (`last_ip`, либо «first → last» при различии) и User-Agent. Высота — от числа строк. Компонент принимает необязательную фиксированную ширину для тестов в jsdom (где `ResponsiveContainer` имеет нулевой размер).
  - `ProjectAccessesDrawer.tsx`: в `extra` Drawer — кнопка «Статистика» (`BarChartOutlined`) с колбэком `onOpenStatistics`, видимая и при ошибке/пустом списке; действие строки — красная `IconButton` с подсказкой «Отозвать доступ» (`StopOutlined`); `modal.confirm` с заголовком «Отозвать доступ?», текстом «Ссылка <label> перестанет открываться в течение 5 минут. История посещений сохранится.», `okText` «Отозвать доступ». Проп `onDelete` → `onRevoke`.
  - `ProjectsScreen.tsx` хранит флаг открытия статистики, рендерит `AccessStatisticsModal` для проекта Drawer «Доступы» и закрывает её при закрытии Drawer/смене проекта.
  - Переименования ради соответствия поведению: `deleteProjectAccess` → `revokeProjectAccess`, `useProjectAccesses().deleteAccess` → `revokeAccess` (запрос по-прежнему `DELETE`).
- Тест скрипта heartbeat: `services/frontend/src/test/heartbeat.test.ts` читает `../../.docker-compose/nginx/heartbeat.js` относительно корня пакета через `node:fs` и исполняет его в jsdom с `vi.useFakeTimers()` и замоканным `fetch`; это единственный JS-раннер в репозитории, а сам скрипт не является модулем frontend (поэтому тест размещён в `src/test`, а не рядом с модулем).

### 12. Системный nginx прода (инструкция `docs/instructions/deploy.md`)

Добавляется раздел с эталонной конфигурацией домена презентаций:
- общий файл `/etc/nginx/conf.d/teachloom-presentations-maps.conf` с двумя `map` (`$tl_project`, `$tl_has_token`) — объявляется один раз на сервер, иначе nginx падает на дубле переменной;
- в `/etc/nginx/sites-available/<prefix>.conf` до `server`: `proxy_cache_path /var/cache/nginx/<prefix>_tl_auth ... keys_zone=<prefix>_tl_auth:10m ...` и `limit_req_zone $binary_remote_addr zone=<prefix>_tl_ping:10m rate=60r/m;` — уникальные имена зон на инстанс;
- в `server` презентаций — те же локации, что в Docker, с `proxy_pass http://127.0.0.1:<BACKEND_PORT>/...`, `root` каталога проектов инстанса, `401.html` и `heartbeat.js` из `/var/www/teachloom/`;
- шаги: скопировать `heartbeat.js` (`0644`) в `/var/www/teachloom/`, `sudo nginx -t`, `sudo systemctl reload nginx`; миграция применяется штатно `deploy.sh`.
Ограничение «отзыв действует до 5 минут» явно указывается в `presentations-nginx.md`, `deploy.md` и `backend.md`.

### 13. Документация и CHANGELOG

Обновляются: `docs/instructions/presentations-nginx.md` (кэш, ключ, диагностический заголовок, heartbeat, пинг, `limit_req`, `_tl`, удаление фразы о мгновенном отзыве), `docs/instructions/deploy.md` (решение 12), `docs/instructions/backend.md` (таблица `access_sessions`, миграция `20261221_0003`, отзыв вместо удаления, `X-Accel-Expires`, новые маршруты, `ACCESS_SESSION_TTL_MINUTES`), `docs/instructions/frontend.md` (окно «Статистика», `recharts`, тексты отзыва), `docs/instructions/smoke.md` (строки матрицы для кэша, пинга и списка сессий; в Проходе 3 — вводный абзац раздела nginx без совета хранить токены в файлах и строки быстрых повторов из решения 15), `docs/CHANGELOG.md` (раздел «Не выпущено»). README корня меняется только если в нём есть устаревшее описание (сейчас — только ссылки на инструкции).

### 14. Проверки и критерии готовности

- Backend (`services/backend`): `make format` → `make lint` → `make test` (все тесты зелёные, coverage `>= 90%` всего `src`, без новых `omit`) и `uv run basedpyright` — exit code `0`. Тесты: `tests/unit/test_access_session_service.py` (все ветки ping и list), `tests/unit/test_access_session_repositories.py` (SQL `touch_active`/периода через компиляцию под `postgresql`, по образцу `test_project_access_repositories.py`), дополнение `tests/unit/test_project_access_service.py` (`X-Accel-Expires`-расчёт, `_tl`, отзыв, повторный отзыв), `tests/unit/test_project_access_settings.py` (TTL по умолчанию и вне диапазона), `tests/api/test_access_sessions.py` (cookie `tl_session` с `Path`, `no-store`, 400/401, OpenAPI без `422` и без проекции), `tests/api/test_project_accesses.py` (`X-Accel-Expires`, отзыв), проверка миграции `20261221_0003` в `tests/test_runtime_units.py` (по образцу `test_initial_migration`, с подменой `op`), автоматический `tests/unit/test_model_descriptions.py`; in-process тест порядка `commit` → `http.response.start`, одной сессии на запрос и `500` при сбое `commit` (решение 15, `tasks.md` 7.1).
- Frontend (`services/frontend`): `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` — exit code `0`; затем `make fe-build && make fe` и `docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400`.
- Секреты в упавшем E2E (решение 16, `tasks.md` группа 8): Vitest `e2e/support/redaction.test.ts` (включая `redactTestInfoErrors`), `npx playwright test --list` (только `smoke.spec.ts`), одноразовый probe с контрольным прогоном (вхождения в каждом сценарии) и `rg -F 'TL-FAKE-'` по выводу и `outputDir` без вхождений, в том числе для упавшего матчера после ввода пароля; регулярное выражение 8.6 по `services/frontend/test-results` не считает утечкой уже замаскированные значения (`<redacted>`/`<REDACTED>` без учёта регистра); полный `npm run test:e2e` — проходом quality_gate после восстановления сети Docker.
- nginx: `make infra`, `docker restart teachloom-presentations-nginx` (смонтированный файл конфигурации мог смениться по inode), `docker exec teachloom-presentations-nginx nginx -t` — exit code `0`.
- Smoke по `.agents/skills/smoke/SKILL.md` после `make be-build && make be-migrate && make be` — см. `tasks.md`, группа 6.

### 15. Фиксация транзакции до отправки ответа (Проход 3)

Проблема: при scope `"request"` ответ уходит клиенту раньше `commit`, поэтому следующий запрос клиента может не увидеть только что созданную ссылку (`401` при входе по токену сразу после выдачи) или созданную сессию (второй пинг без паузы создаёт новую запись). Это нарушает требования «вход по ссылке сразу после выдачи» и «одна сессия на пинги в пределах TTL»; поведение существовало до 009, но новые сценарии делают его наблюдаемым.

Решение: в `depends/repositories.py` все три фабрики (`get_access_session_repository`, `get_project_access_repository`, `get_teacher_entry_ticket_repository`) объявляют `session: Annotated[AsyncSession, Depends(get_session, scope="function")]`. `get_session` не меняется (по-прежнему `commit` после `yield`, `rollback` и повторный `raise` при исключении); `api/`, сервисы и репозитории не меняются; бизнес-логика и `.commit()` в сервисах не появляются.

- **Одна сессия на запрос.** Scope входит в ключ кэша зависимости, поэтому он MUST быть одинаковым во всех фабриках: при смешении `Depends(get_session)` и `Depends(get_session, scope="function")` маршрут с двумя репозиториями (`get_access_session_service`) получил бы две сессии. Фабрики репозиториев — обычные функции, поэтому ограничение FastAPI «генератор со scope `request` не может зависеть от `function`» не срабатывает.
- **Порядок.** `function_stack` закрывается после обработчика маршрута и сериализации ответа, но до `await response(...)`: `commit` → `http.response.start`. Ошибка маршрута проходит через `get_session` (rollback) и далее в обработчики приложения, как сейчас.
- **Сбой `commit`.** Исключение поднимается до отправки ответа и превращается обработчиком `Exception` в `500` со строковым `detail`; раньше клиент мог получить `200`, а данные терялись. Это исправление корректности, не выбор поведения для пользователя.
- **Цена.** Задержка ответа увеличивается на время `commit` (единицы миллисекунд в той же сети), что не заметно ни преподавателю, ни heartbeat.
- **Правило проекта.** Строка skill «HTTP DI репозиториев — общий `Depends(get_session)`» уточняется до `Depends(get_session, scope="function")` с причиной; инструкция `docs/instructions/backend.md` описывает момент фиксации.

Отвергнуто:
- `commit` в сервисах или маршрутах — нарушает правила слоёв (сервисы без `.commit()`, `api` без логики).
- Middleware/обёртка `request_response` с собственной сессией — шире, дублирует DI и противоречит правилу «нельзя смешивать с отдельным `SessionFactory()`».
- Пауза или повтор в smoke и heartbeat — маскирует гонку, требования для пользователя остаются нарушенными.
- Глобальное изменение FastAPI/Starlette — вне объёма, версия `0.168.2` уже поддерживает `scope="function"`.

### 16. Секреты в выводе и артефактах упавшего E2E (Проходы 4–5)

Дефект quality_gate (Проход 2): при падении `e2e/smoke.spec.ts` значения cookie преподавателя `access_token`/`refresh_token` попали в вывод list-репортера и в `services/frontend/test-results/<тест>/error-context.md`.

Причина (подтверждена чтением кода `@playwright/test` `1.66.0` в `node_modules`, без запуска E2E):
- **Call log `APIRequestContext` (наблюдаемая утечка).** Фикстура `request` сохраняет cookie из `Set-Cookie` ответа `POST /auth/login` и отправляет их в следующих запросах. Клиент пишет в call log метод и URL (`→ GET ...`), **все заголовки запроса**, включая `cookie`, а после ответа — статус и **все заголовки ответа**, включая `set-cookie` (`playwright-core/lib/coreBundle.js`, `fetchLog`). При ошибке вызова call log входит в `error.message`/`error.stack`, оттуда в `testInfo.errors`, вывод репортера и раздел `# Error details` файла `error-context.md` (`playwright/lib/errorContext.js`). В отчёте gate это `apiRequestContext.get: Request context disposed` на `GET /projects/<проект>/accesses` после тайм-аута теста. Тело запроса (пароль в `POST /auth/login`) в call log не пишется.
- **Call log `locator.fill` (потенциальная утечка пароля).** `_fill` первым шагом пишет `fill("<значение>")`, поэтому ошибка или тайм-аут `page.getByLabel("Пароль").fill(teacherPassword)` выводит пароль.
- **ARIA snapshot страницы при закрытии контекста (`# Page snapshot`, потенциальная утечка пароля).** При падении runner снимает `page.ariaSnapshot({ mode: "ai" })` первой страницы при закрытии контекста (`_takePageSnapshot`). Для `input`/`textarea` дочерним текстом узла становится `element.value` для всех типов, кроме `checkbox`/`radio`/`file`, то есть и для `type="password"`. Если тест упадёт на `/login` после ввода, пароль попадёт в `# Page snapshot`.
- **Снимок упавшего матчера (`errorContext`, подтверждённая утечка пароля, Проход 5).** Probe backend (Проход 4) нашёл фиктивный пароль в `# Error details` файла `error-context.md` после падения `expect(page).toHaveURL(...)` при уже очищаемом в teardown поле. Механизм (`playwright-core`/`playwright` `1.66.0`):
  - при неуспехе матчера страницы или локатора сервер сразу, до возврата ошибки в тест, снимает `injected.ariaSnapshotForExpectFailure(document.body, { mode: "default" })` (`playwright-core/lib/coreBundle.js`, ≈ стр. 26515–26522; `expect(page).toHaveURL` разрешается в `<html>` и идёт тем же путём). Значение поля пароля в снимке — дочерний текст узла `textbox`, в YAML экранируются только `\`, `"` и управляющие символы (`yamlEscapeValueIfNeeded`);
  - снимок приходит в `error.matcherResult.ariaSnapshot`; `_failWithError` → `testInfoError` (`playwright/lib/worker/workerProcessEntry.js`, ≈ стр. 827–833, 1103–1112) кладёт в `testInfo.errors` **сериализованный объект** `{ message, stack, …, errorContext }` — обычный изменяемый объект, на который ссылается `testInfo.errors`. Поле `errorContext?: string` — публичное поле типа `TestInfoError` (`playwright/types/test.d.ts`);
  - teardown фикстур теста (`teardownScope`, обратный порядок создания; зависимые раньше зависимостей) выполняется после функции теста и `afterEach`. Переопределённая `page` разбирается раньше `context` (там `willCloseBrowserContext` → `_takePageSnapshot`), а автофикстура `_setupArtifacts` (создаётся первой) — последней: в её teardown `didFinishTest` вызывает `buildErrorContext({ errors: testInfo.errors, … })` и пишет `error-context.md` (`playwright/lib/index.js`, ≈ стр. 692–722). `# Error details` содержит `message` каждой ошибки и `errorContext` в блоке `yaml`. Если у какой-либо ошибки есть `errorContext`, `_takePageSnapshot` пропускается и `# Page snapshot` не пишется;
  - payload репортеров (`testEnd`) строится `buildTestEndPayload` после teardown фикстур из тех же объектов, а `toTestInfoErrorPayload` передаёт только `message`, `stack`, `value`, `cause`: `errorContext` в вывод репортера не попадает никогда, только в `error-context.md`;
  - следовательно, изменение `message`/`stack`/`value`/`errorContext`/`cause` у элементов `testInfo.errors` в teardown переопределённой `page` видно и `error-context.md`, и итоговому выводу репортера. `PLAYWRIGHT_NO_COPY_PROMPT` этот канал не закрывает (влияет только на `_takePageSnapshot`).
- **Ошибки шагов (`stepEnd`) для других репортеров (остаточный риск).** Ошибка API-вызова или матчера сериализуется в `step.error` в момент завершения шага, до маскирования в `Proxy`/teardown, и уходит в `stepEnd`. Репортер `list` ошибки шагов не печатает (probe Прохода 4: 0 вхождений в выводе), но `html`/`json`/`blob` их сохраняют.
- **Trace (потенциально в CI).** `trace: "on-first-retry"` при `CI` (`retries: 1`) пишет в `trace.zip` сеть с заголовками `cookie`/`set-cookie`, тела API-запросов (пароль), параметры `fill` и DOM-снимки со значениями полей (`__playwright_value_`). Workflow `.github/workflows/deploy-release.yml` E2E сейчас не запускает, но конфигурация это допускает.
- В самом тесте нет `console.log`, `storageState`, сравнения cookie и т. п.: секреты выводит только Playwright.

Решение — маскирование на границах, где секреты попадают в ошибки, плюс отключение артефактов, которые нельзя маскировать. Проверки теста не меняются:
- `services/frontend/e2e/support/redaction.ts` — чистые функции без импорта Playwright: константа `REDACTED = "<redacted>"`; `redactSecrets(text, secrets = [])` маскирует значения строк заголовков `cookie`, `set-cookie`, `authorization` (регистр не важен, имя заголовка сохраняется), пары `имя=значение` cookie `access_token`, `refresh_token`, `tl_teacher_session`, `tl_project_access`, `tl_session`, параметр `token=` в URL и точные вхождения строк из `secrets`, пустые и пробельные строки игнорируются; `redactError(error, secrets = [])` маскирует `message` и `stack` **того же** экземпляра `Error` (класс и кадры стека сохраняются, поэтому раздел `# Test source` по-прежнему указывает на строку теста), удаляет `cause`, а не-`Error` превращает в `new Error(redactSecrets(String(error)))`; `redactTestInfoErrors(errors, secrets = [])` (Проход 5) на структурном типе `{ message?, stack?, value?, errorContext?, cause? }` (без импорта типов Playwright) **на месте** применяет `redactSecrets` к строковым полям `message`, `stack`, `value`, `errorContext` каждого элемента и рекурсивно к `cause`; остальные поля (`location` и т. п.) и сами объекты массива сохраняются, потому что Playwright держит на них ссылки.
- `services/frontend/e2e/support/fixtures.ts` — `test = base.extend(...)` и реэкспорт `expect`:
  - фикстура `request` отдаёт `Proxy` над исходным `APIRequestContext`: функции-свойства вызываются на исходном объекте, отказ промиса проходит через `redactError` с паролем из `PLAYWRIGHT_TEACHER_PASSWORD`. Это покрывает и тайм-аут теста, когда ожидающий запрос отклоняется при закрытии контекста;
  - фикстура `page` после `use` (Проход 5): (1) если `testInfo.errors.length > 0`, вызывает `redactTestInfoErrors(testInfo.errors, secrets)`, где `secrets` — пароль из `PLAYWRIGHT_TEACHER_PASSWORD` и все значения, переданные в `fillSecret` в этом worker; это закрывает снимок упавшего матчера (`errorContext`) и значения, попавшие в текст ошибки матчера (`Received: …`); (2) при `testInfo.status !== testInfo.expectedStatus` очищает значения всех `input[type="password"]` через `page.evaluate`, ошибки очистки игнорируются — для `# Page snapshot`, который снимается при закрытии `context`, уже после teardown переопределённой `page`. Матчеры со снимком (страницы и локатора) требуют `page`, поэтому teardown этой фикстуры достаточно; автофикстура не нужна;
  - `fillSecret(locator, value)` сначала добавляет непустое `value` в модульный `Set` секретов worker (Проход 5; используется teardown `page`), затем вызывает `locator.fill(value)` и при ошибке выбрасывает `redactError(error, [value])`;
  - второй параметр фикстур называется не `use` (например `provide`): правило `react-hooks/rules-of-hooks` из `eslint-config-next` считает вызов `use(...)` хуком React. `eslint-disable` не нужен.
- `e2e/smoke.spec.ts`: `test`/`expect` импортируются из `./support/fixtures`, из `@playwright/test` остаётся только `import type { Route }`; ввод реального пароля — `fillSecret(page.getByLabel("Пароль"), teacherPassword!)`. Ожидания, моки и порядок шагов не меняются. В изолированном сценарии с фиктивным паролем `e2e-teacher-password` обычный `fill` допустим.
- `playwright.config.ts`: `testMatch: "**/*.spec.ts"` (сейчас единственный файл — `smoke.spec.ts`, состав тестов не меняется), в `use` явно `trace: "off"`, `screenshot: "off"`, `video: "off"` с комментарием-причиной: trace и видео не маскируются средствами Playwright. Отладка с trace допустима только с фиктивным паролем и моками, не с паролем живого backend.
- Unit-тест рядом с модулем (правило frontend skill): `e2e/support/redaction.test.ts` (Vitest). `vitest.config.mts`: `include` дополняется `"e2e/support/**/*.test.ts"`, `exclude` `"e2e/**"` сужается до `"e2e/**/*.spec.ts"`. Без `testMatch` Playwright подхватил бы `*.test.ts` из `e2e`.

Проверка без живого окружения (Docker не нужен):
- Vitest на фиктивных значениях `TL-FAKE-*`: call log с `cookie`/`set-cookie`/`authorization`, cookie `tl_*`, `?token=`, `fill("<пароль>")` и точный секрет маскируются; метод, URL, статус и прочие строки сохраняются; `redactError` возвращает тот же экземпляр с замаскированными `message`/`stack` и без `cause`; пустой секрет текст не меняет; `redactTestInfoErrors` маскирует на месте `errorContext` (yaml-строка `- textbox "Пароль": <пароль>`, в том числе пароль с `"` и `\` в экранированном виде), `message`, `stack`, `value` и вложенный `cause`, сохраняя тот же массив, те же объекты, `location` и прочие узлы снимка.
- Одноразовый probe Playwright во временном каталоге вне репозитория (`/dev/shm`): локальный HTTP-сервер на `127.0.0.1` выдаёт фиктивные cookie и «зависает» на отдельном пути. Probe воспроизводит тайм-аут теста с ожидающим `request.get`, тайм-аут самого запроса, падение матчера страницы `expect(page).toHaveURL(...)` после `fillSecret` в поле пароля (`page.setContent`), падение матчера локатора на заполненном поле пароля (Проход 5) и ошибку `fillSecret` на недоступном для ввода поле. Фиктивные значения собираются во время выполнения (раздел `# Test source` цитирует исходник spec), прогон с исправлением — без `PLAYWRIGHT_TEACHER_PASSWORD`, чтобы проверить маскирование по значениям из `fillSecret`. Контрольный прогон тех же сценариев на `@playwright/test` и обычном `fill` должен найти `TL-FAKE-` в выводе или `error-context.md` **каждого** сценария и тем самым доказать чувствительность probe. Прогон с `./support/fixtures` — ни одного вхождения `TL-FAKE-` в выводе и в `outputDir`, `<redacted>` присутствует. Регулярное выражение заголовков/cookie из `tasks.md` 8.6 к каталогу probe не применяется: `# Test source` цитирует код его HTTP-сервера (`access_token=${…}`), а значения проверяет поиск `TL-FAKE-`. Если с исправлением вхождения остаются, исполнитель возвращает это planner и не расширяет маскирование сам.
- Полный `npm run test:e2e` против живого окружения выполняет quality_gate отдельным проходом после восстановления сети Docker.

Отклонённые варианты:
- `PLAYWRIGHT_NO_COPY_PROMPT=1` — недокументированная внутренняя переменная, к тому же убирает весь `# Page snapshot`, полезный для отладки.
- Пользовательский репортер — `error-context.md` пишет worker до репортера, а вывод других репортеров (`--reporter`) не защищается.
- Убрать cookie из `request` или проверять API через `fetch` в браузере — меняет и ослабляет проверку реального API после входа.
- Обёртка всего тела теста в `try/catch` — Playwright требует деструктуризацию фикстур в первом параметре функции теста, общая обёртка не выразима без повторения в каждом тесте и не закрывает канал ARIA snapshot.
- Удаление `errorContext` в teardown `page` (вариант (б) backend, Проход 5) — `# Page snapshot` снимался бы при закрытии контекста уже по очищенному полю, но теряется снимок получателя в момент падения (точнее снимка при закрытии), результат зависит от успешной очистки через `page.evaluate` и от внутреннего условия пропуска `_takePageSnapshot`, а прочие секреты в снимке (`?token=` в поле «Ссылка для доступа») остаются. Маскирование (`redactTestInfoErrors`) сохраняет диагностику и опирается на публичное поле `TestInfoError.errorContext`.
- Очистка поля пароля сразу после ввода или входа — утечка возникает именно при неуспешном входе, когда страница остаётся на `/login` с заполненным полем; очистка между нажатием «Войти» и `toHaveURL` добавляет шаг в тест, гоняется с отправкой формы и не покрывает другие матчеры между вводом и входом.
- Только точное маскирование пароля в общем `redactSecrets` без доступа к `testInfo.errors` — `errorContext` не проходит через `Error`, который видят `Proxy`/`fillSecret`, поэтому без шага в teardown маска к нему не применяется. Точное значение из env и `fillSecret` используется как список `secrets` внутри выбранного решения.
- Хук `test.afterEach` или постобработка файлов репортером — `afterEach` пришлось бы повторять в каждом spec-файле; `error-context.md` пишет worker после всех фикстур, а `errorContext` в payload репортера не передаётся.

## Risks / Trade-offs

- [Отозванная ссылка работает до 5 минут] → принято пользователем; документация и текст подтверждения во frontend говорят об этом явно; прямой вызов backend отказывает сразу.
- [Кэш принимает решение на проект, а не на путь] → служебные пути (`/`, `/index.html`, `meta.json`, dotfiles, `/_tl`) отсекаются локациями nginx до `auth_request`, а для остальных путей проекта решение backend не зависит от пути; закодированные варианты имени дают только промахи кэша.
- [Преподаватель с просроченным JWT ещё до 5 минут видит проект из кэша] → в пределах принятой задержки; отозвать JWT преподавателя и сейчас нельзя (stateless).
- [HTML без `</html>` не получает скрипт] → такие сессии не учитываются; все текущие презентации PresentationMaster заканчиваются `</html>` (проверено в Проходе 2); smoke проверяет ровно один тег на всех HTML `PROJECTS_PATH` и запись сессии из настоящего браузера; ограничение фиксируется в `presentations-nginx.md`.
- [Первое вхождение `</html>` внутри инлайн-скрипта или строки раньше настоящего тега] → тег скрипта окажется внутри строки и может сломать этот инлайн-скрипт; в текущих презентациях `</html>` встречается ровно один раз, а файлы `.js` подстановку не проходят; фиксируется в инструкции.
- [Класс за одним NAT упирается в `limit_req`] → `burst=30 nodelay`, пропущенный пинг повторяется через 60 с и сдвигает начало сессии не более чем на минуту.
- [Внешний reverse proxy перед Docker nginx подменяет `$remote_addr`] → для локального Docker это не прод; в проде TLS и пинг обслуживает системный nginx, видящий реальный IP; в `presentations-nginx.md` отмечается необходимость `real_ip` при внешнем прокси.
- [`POST /access-sessions/ping` и `GET /project-accesses/verify` доступны и через публичный API-домен с поддельным `X-Real-IP`] → без валидной cookie ссылки ничего не пишется, подделать можно только IP собственной сессии; закрытие внутренних маршрутов на API-домене вне объёма change и отмечается как риск.
- [Две вкладки без cookie одновременно создают две сессии] → редкий случай первого открытия, принимается.
- [Отключённая парольная защита — статистика пустая] → фиксируется в `backend.md`; smoke выполняется при включённой защите (так настроено локально).
- [Рост таблицы `access_sessions` без очистки] → не больше одной строки на 30 минут просмотра устройства; индекс по `(project_access_id, last_seen_at)`; очистка явно вне объёма.
- [`recharts` в jsdom без размеров] → диаграмма принимает фиксированную ширину в тестах; логика данных покрыта чистыми функциями сервиса.
- [Новая фабрика репозитория объявлена с `Depends(get_session)` без `scope="function"`] → снова ответ раньше `commit` и две сессии на запрос при смешении; in-process тест (решение 15) проверяет все фабрики `depends/repositories.py`, правило закреплено в skill и `backend.md`.
- [Новый E2E-тест импортирует `test` из `@playwright/test` напрямую или вводит пароль обычным `fill`] → секреты снова попадут в вывод при падении; правило закреплено в frontend skill и `frontend.md`, проверка `rg` в задаче 8.5 допускает в `e2e/*.spec.ts` только `import type` из `@playwright/test`; trace/video/screenshot выключены в конфигурации.
- [Маскирование по шаблонам не знает о будущих секретах с другими именами] → новые cookie/заголовки добавляются в `redaction.ts` вместе с unit-тестом; точный пароль маскируется независимо от формата.
- [Ошибки шагов в репортерах `html`/`json`/`blob` сериализуются до маскирования] → в конфигурации только `list`, который их не печатает; в `frontend.md` фиксируется: с паролем живого backend запускать E2E только с репортером по умолчанию из конфигурации, без `--reporter`.
- [`# Page snapshot` при закрытии контекста (падение без снимка матчера) содержит видимые значения полей кроме очищенного пароля, например ссылку с `?token=` в окне «Поделиться» после создания доступа] → текущий smoke ссылок не создаёт и закрывает окно «Отменой»; маскировать `# Page snapshot` из фикстуры нельзя (он хранится во внутреннем `ArtifactsRecorder`). Новый E2E, создающий ссылки доступа, требует отдельного решения planner.
- [Пароль с последовательностями пробелов или управляющими символами может отличаться в ARIA-снимке от точного значения] → маскируются исходное и JSON-экранированное значение (совпадает с YAML-экранированием Playwright для `\`, `"`, `\n`, `\t`); пароль преподавателя задаётся без управляющих символов.

## Migration Plan

1. Backend: `make be-build && make be-migrate && make be` применяют `20261221_0003` (создание таблицы, существующие данные не меняются). Откат — `alembic downgrade 20261218_0002` (удаляет только `access_sessions`; отозванные ссылки остаются как истёкшие).
2. Docker nginx: `make infra` пересоздаёт контейнер с новым монтированием `heartbeat.js`; затем `docker restart teachloom-presentations-nginx` и `nginx -t`. Откат — прежние `presentations.conf` и compose.
3. Frontend: `make fe-build && make fe`.
4. Прод: штатный релиз (`deploy.sh` выполнит миграцию), затем ручное применение nginx по `deploy.md` и `sudo nginx -t && sudo systemctl reload nginx`. До применения nginx прод работает как раньше (без кэша и без пингов), новые endpoint просто не вызываются — порядок развёртывания безопасен.
