# Деплой и CI/CD TeachLoom

Промышленное развёртывание выполняется автоматически через GitHub Actions (`.github/workflows/deploy-release.yml`) и серверный скрипт обновления `/home/loomupdate/scripts/deploy.sh` (хранится только на сервере, в репозиторий не коммитится).

> Фактические адреса, нестандартный SSH-порт, отпечатки ключей и параметры конкретных установок хранятся локально в gitignored-каталоге `.infra/docs/`.

## CI/CD workflow (`.github/workflows/deploy-release.yml`)

- **Триггеры:** `push` в ветку `release` и ручной запуск `workflow_dispatch` (с опциональными параметрами `instance` и `tag`).
- **Concurrency:** `group: deploy-release`, `cancel-in-progress: false` (последовательное выполнение без отмены активного деплоя).
- **Права:** `permissions: {}` на уровне workflow; `contents: read` у проверок, `contents: read` + `packages: write` только у задач сборки образов.
- **Граф зависимостей:** три проверки → три сборки и публикации в GHCR → SSH-деплой. Каждая сборка зависит от всех проверок, деплой зависит от всех сборок.
  - `backend-check`: `uv sync --locked`, `ruff check .`, `ruff format --check .`, `mypy src tests`, `flake8 src tests`, `basedpyright`, `pytest -m "not infrastructure"`.
  - `frontend-check`: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.
  - `mcp-check`: `uv sync --locked`, `ruff format --check .`, `ruff check .`, `basedpyright`, `pytest`.
  - `backend-build`, `frontend-build`, `mcp-build`: публикуют `ghcr.io/<owner>/teachloom-backend`, `ghcr.io/<owner>/teachloom-frontend`, `ghcr.io/<owner>/teachloom-mcp` с тегами `sha-<short>` и `release` и меткой `org.opencontainers.image.source`. Образ frontend собирается с `--build-arg NEXT_PUBLIC_API_BASE_URL=auto` и `--build-arg NEXT_PUBLIC_MCP_BASE_URL=auto`.
  - `deploy`: подключение по SSH через встроенный `openssh-client` (временные ключ и `known_hosts` в `$RUNNER_TEMP` с правами `0600` и удалением в `trap ... EXIT`, `StrictHostKeyChecking=yes`, `IdentitiesOnly=yes`, `BatchMode=yes`).

### GitHub Repository Secrets

| Секрет | Назначение |
|---|---|
| `SSH_HOST` | Адрес сервера |
| `SSH_PORT` | Порт SSH |
| `SSH_USER` | Пользователь деплоя (`loomupdate`) |
| `SSH_PRIVATE_KEY` | Отдельный приватный ключ `ed25519` для GitHub Actions |
| `SSH_KNOWN_HOSTS` | Публичный `ed25519` host key сервера |

## Серверная схема и мультиинстансность

Каждый инстанс имеет префикс `<prefix>`, собственную Docker-сеть `<prefix>_teachloom_network` и локальные порты строго на `127.0.0.1` с шагом `+100` (начиная с `5100` БД, `8100` backend, `3100` frontend).

Имена контейнеров:
- `<prefix>-teachloom-db` — PostgreSQL 17 (управляется `teachloom` в `~/infrastructure/docker-compose.yml`).
- `<prefix>-teachloom-backend`, `<prefix>-teachloom-migration`, `<prefix>-teachloom-frontend` и `<prefix>-teachloom-mcp` — управляются `loomupdate` напрямую через `docker run` без `docker compose`.

### Каталог `/home/loomupdate/scripts/`

- `deploy.sh` (`0750`) — скрипт обновления (`--all` или `--instance <prefix>`, опционально `--tag <tag>`). Использует `flock`, скачивает образы до остановки работающих контейнеров, запускает одноразовую миграцию `alembic -c alembic.ini upgrade head` (при `SKIP_MIGRATIONS=true` пропускает), проверяет `/health` backend и доступность frontend и откатывает контейнеры на предыдущие `Image` ID при ошибке. После успешного обновления всех инстансов очищает dangling-образы.
- `instances.manifest` (`0640`) — список префиксов инстансов для `--all` (один префикс на строку, пустые строки и `#`-комментарии игнорируются).
- `env/` (`0700`):
  - `<prefix>.deploy.env` (`0600`) — параметры инстанса (`PREFIX`, `DOCKER_NETWORK`, `BACKEND_IMAGE`, `FRONTEND_IMAGE`, `BACKEND_PORT`, `FRONTEND_PORT`, `PROJECTS_PATH`, `BACKEND_ENV_FILE`, `FRONTEND_ENV_FILE`, а для MCP — `MCP_IMAGE`, `MCP_PORT`, `MCP_ENV_FILE`).
  - `<prefix>.backend.env` (`0600`) — переменные окружения backend. **Важно:** `docker run --env-file` не снимает кавычки и не интерполирует `$`, поэтому значения (включая `TEACHER_PASSWORD_HASH`) записываются **без кавычек**. Переменную `CORS_ORIGINS` (тип `list[str]`) задавайте как JSON-массив, например `CORS_ORIGINS=["https://example.com"]`, поскольку `pydantic-settings` декодирует `list[str]` из окружения как JSON до `field_validator`.
  - `<prefix>.frontend.env` (`0600`) — `PORT=3400`, `HOSTNAME=0.0.0.0`.

## Системный Nginx, HTTPS и безопасность

- Reverse proxy настроен в системном `nginx` (без Docker-контейнера `presentations-nginx`): один файл `/etc/nginx/sites-available/<prefix>.conf` на инстанс с тремя `server`-блоками (frontend, `api.<домен>`, домен презентаций с `auth_request`, кэшем проверки доступа, скриптом heartbeat и автономной страницей `/var/www/teachloom/401.html`). Эталонная конфигурация домена презентаций — в разделе «Домен презентаций: кэш проверки, heartbeat и пинг».
- CORS-заголовки выставляет FastAPI (`CORS_ORIGINS`), `nginx` их не дублирует.
- Для каждого инстанса выпускаются два отдельных TLS-сертификата Let's Encrypt через `certbot --nginx`:
  - `<prefix>-app` — домены приложения и `api.<домен>`;
  - `<prefix>-pres` — отдельно домен презентаций (чтобы домены преподавателя не попадали в SAN).
- Все порты Docker публикуются только на `127.0.0.1` (так как Docker обходит `ufw`), а на хосте включён `ufw` с политикой `default deny incoming` и разрешёнными только SSH-портом, `80/tcp` и `443/tcp`.

## Подключение MCP к экземпляру

Перед промышленным выпуском расширьте серверный `deploy.sh` и окружение каждого
экземпляра. Скрипт обновляется на хосте. Подготовку и проверку конфигурации
выполняйте на стенде.

1. В `<prefix>.deploy.env` добавьте `MCP_IMAGE=ghcr.io/<owner>/teachloom-mcp`,
   `MCP_PORT` (свободный loopback-порт, например 8111 у первого экземпляра)
   и `MCP_ENV_FILE` (абсолютный путь к `<prefix>.mcp.env`). Подготовьте этот файл с
   правами `0600`, без внешних кавычек вокруг значений:
   ```dotenv
   BACKEND_URL=http://<prefix>-teachloom-backend:8000
   MCP_ALLOWED_HOSTS=["api.example.com"]
   MCP_ALLOWED_ORIGINS=[]
   SENTRY_ENABLED=false
   ```
   Подставьте имя контейнера своего экземпляра и его API-домен. Клиент без
   `Origin` поддерживается по умолчанию. Для известных браузерных клиентов
   добавьте их точные origin (с протоколом и, если нужно, портом).
2. Под блокировкой `flock` проверьте конфигурацию, скачайте все три образа с
   одним тегом и сохраните идентификаторы текущих образов и параметры запуска
   для отката. Если нужный образ отсутствует, оставьте прежние контейнеры в работе.
3. Выполните штатную миграцию и дождитесь её успешного завершения до замены
   контейнеров. Запустите backend и дождитесь успешного
   `GET http://127.0.0.1:<BACKEND_PORT>/health`. Затем запустите MCP и frontend.
   Для MCP используйте параметры своего экземпляра:
   ```bash
   docker run -d --name "${PREFIX}-teachloom-mcp" --restart unless-stopped \
     --network "$DOCKER_NETWORK" --env-file "$MCP_ENV_FILE" \
     -p "127.0.0.1:${MCP_PORT}:8000" "${MCP_IMAGE}:${deploy_tag}"
   ```
   Сеть MCP должна совпадать с сетью backend этого же экземпляра.
4. С ограничением времени дождитесь ответа `200 {"status":"ok"}` на
   `GET http://127.0.0.1:<MCP_PORT>/health` и проверьте доступность frontend.
   При ошибке восстановите предыдущий комплект контейнеров и проверьте их
   доступность. При первом подключении удалите неработающий MCP. Откат
   контейнеров сам по себе не откатывает миграции БД.

### Маршруты MCP в системном nginx

В HTTPS-блоке API добавьте точный маршрут `/mcp` и префикс `/t/`, который
охватывает ссылки с токеном и не отдаёт их backend. Передавайте запросы без
замены URI. Хост и origin проверяет MCP по спискам экземпляра.

```nginx
# В TLS server для API-домена.
location = /mcp {
    include /etc/nginx/snippets/<prefix>-teachloom-mcp.conf;
}
location ^~ /t/ {
    include /etc/nginx/snippets/<prefix>-teachloom-mcp.conf;
}
```

Содержимое `<prefix>-teachloom-mcp.conf` (подставьте `MCP_PORT`):

```nginx
access_log off;
error_log /dev/null crit;
proxy_pass http://127.0.0.1:<MCP_PORT>;
proxy_http_version 1.1;
proxy_set_header Host $http_host;
proxy_set_header Origin $http_origin;
proxy_set_header Authorization $http_authorization;
proxy_set_header Cookie "";
proxy_set_header Referer "";
proxy_set_header Connection "";
proxy_cache off;
proxy_buffering off;
proxy_hide_header Cache-Control;
add_header Cache-Control "no-store" always;
```

Журналы API-домена и HTTP→HTTPS редиректа не должны содержать исходный URI,
реферер, заголовки авторизации или тело запроса и ответа. Для журналов доступа
вне MCP-локаций используйте отдельный `log_format` без этих полей. Чтобы не
записать исходный URI в error log при ошибках до выбора location, отключите
error log (`error_log /dev/null crit;`) и на уровне server для HTTPS API, его
HTTP-редиректа и обработчика запросов с неизвестным Host. Не добавляйте внешние
прокси с журналированием полных URL для этих маршрутов. Убедитесь, что `/t/`
и `/mcp` идут на loopback-порт нужного экземпляра.

Проверьте конфигурацию командой `sudo nginx -t` перед её применением.
После применения пройдите [сквозную проверку MCP](mcp.md) через HTTPS с
тестовым токеном и проверьте отказ старой ссылки сразу после перевыпуска.

## Домен презентаций: кэш проверки, heartbeat и пинг

Системный `nginx` повторяет поведение Docker-конфигурации `.docker-compose/nginx/presentations.conf` (подробности — `docs/instructions/presentations-nginx.md`). Отличия — только адреса (`127.0.0.1:<BACKEND_PORT>` вместо `teachloom-backend-service:8000`), пути (`/var/www/teachloom/`, каталог проектов инстанса) и уникальные имена зон.

> **Задержка отзыва.** Решение проверки доступа кэшируется в nginx до 5 минут: отозванная или истёкшая ссылка может открываться ещё **до 5 минут**. Это принятое ограничение. Немедленно сбросить кэш инстанса можно, очистив его каталог и перезагрузив nginx: `sudo find /var/cache/nginx/<prefix>_tl_auth -type f -delete && sudo systemctl reload nginx`.

### 1. Общие `map` (один раз на сервер)

Файл `/etc/nginx/conf.d/teachloom-presentations-maps.conf` объявляется **один раз** для всех инстансов: повторное объявление переменной в `map` ломает `nginx -t`.

```nginx
# Первый сегмент исходного URI — имя проекта в ключе кэша проверки доступа.
map $request_uri $tl_project {
    "~^/(?<tl_project_segment>[^/?]+)" $tl_project_segment;
    default "";
}

# Вход по ?token= выдаёт cookie и не должен ни читать, ни писать кэш.
map $request_uri $tl_has_token {
    "~[?&]token=" 1;
    default 0;
}
```

### 2. Зоны инстанса (в `/etc/nginx/sites-available/<prefix>.conf` до `server`)

Имена зон и каталог кэша содержат префикс инстанса, иначе два инстанса делят кэш и лимит:

```nginx
proxy_cache_path /var/cache/nginx/<prefix>_tl_auth levels=1:2 keys_zone=<prefix>_tl_auth:10m max_size=64m inactive=10m use_temp_path=off;
limit_req_zone $binary_remote_addr zone=<prefix>_tl_ping:10m rate=60r/m;
```

Последний уровень `/var/cache/nginx/<prefix>_tl_auth` nginx создаёт сам при запуске/перезагрузке (мастер-процесс выставляет владельца воркеров), но родительский `/var/cache/nginx` в пакете nginx Ubuntu отсутствует, а nginx создаёт каталоги кэша без промежуточных уровней. Создайте его один раз на сервер: `sudo install -d -m 0755 /var/cache/nginx`. Кэш эфемерен.

### 3. `server` домена презентаций

```nginx
server {
    server_name <домен презентаций>;
    # listen 443 ssl; ssl_certificate ...; — управляется certbot (сертификат <prefix>-pres)

    autoindex off;
    absolute_redirect off;

    # Пинг heartbeat — первая regex-локация, без auth_request и без кэша.
    location ~ ^/[^/]+/_tl/ping$ {
        limit_except POST {
            deny all;
        }
        limit_req zone=<prefix>_tl_ping burst=30 nodelay;
        limit_req_status 429;
        # В regex-локации proxy_pass с URI допустим только через переменную, иначе nginx -t падает.
        set $tl_ping_backend "127.0.0.1:<BACKEND_PORT>";
        proxy_pass http://$tl_ping_backend/access-sessions/ping;
        proxy_pass_request_body off;
        proxy_set_header Content-Length "";
        proxy_set_header X-Original-URI $request_uri;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header User-Agent $http_user_agent;
        proxy_set_header Cookie $http_cookie;
    }

    location = / {
        return 404;
    }

    location = /index.html {
        return 404;
    }

    location = /_tl/heartbeat.js {
        root /var/www/teachloom;
        try_files /heartbeat.js =404;
        add_header Cache-Control "public, max-age=3600" always;
    }

    location = /_tl {
        return 404;
    }

    location ^~ /_tl/ {
        return 404;
    }

    location ~* /meta\.json$ {
        return 404;
    }

    location ~ /\. {
        return 404;
    }

    location = /_errors/401.html {
        internal;
        root /var/www/teachloom;
        try_files /401.html =401;
        add_header Cache-Control "no-store" always;
    }

    location = /_auth/verify {
        internal;
        proxy_pass http://127.0.0.1:<BACKEND_PORT>/project-accesses/verify;
        proxy_pass_request_body off;
        proxy_set_header Content-Length "";
        proxy_set_header X-Original-URI $request_uri;
        proxy_set_header Cookie "tl_project_access=$cookie_tl_project_access; tl_teacher_session=$cookie_tl_teacher_session";

        proxy_cache <prefix>_tl_auth;
        proxy_cache_key "$tl_project|$cookie_tl_project_access|$cookie_tl_teacher_session";
        proxy_cache_valid 200 5m;
        proxy_cache_bypass $tl_has_token;
        proxy_no_cache $tl_has_token;
        proxy_cache_lock on;
        proxy_cache_lock_timeout 5s;
    }

    location = /_auth/teacher {
        proxy_pass http://127.0.0.1:<BACKEND_PORT>/teacher-entry/exchange$is_args$args;
        proxy_pass_request_body off;
        proxy_set_header Content-Length "";
        proxy_redirect off;
        proxy_intercept_errors on;
        error_page 400 401 =401 /_errors/401.html;
    }

    location ~ ^/([^/]+)$ {
        return 302 /$1/$is_args$args;
    }

    location / {
        auth_request /_auth/verify;
        auth_request_set $project_access_cookie $upstream_http_set_cookie;
        auth_request_set $tl_auth_cache $upstream_cache_status;
        add_header Set-Cookie $project_access_cookie always;
        add_header Cache-Control "private, no-store" always;
        add_header X-TL-Auth-Cache $tl_auth_cache always;
        error_page 401 /_errors/401.html;

        gzip_static off;
        sub_filter '</html>' '<script src="/_tl/heartbeat.js" defer></script></html>';
        sub_filter_once on;

        root <PROJECTS_PATH инстанса>;
        index index.html;
        try_files $uri $uri/ =404;
    }
}
```

Системный nginx видит реальный IP клиента, поэтому `X-Real-IP $remote_addr` и зона `limit_req` работают без `real_ip`. Модули `http_auth_request`, `http_sub` и `http_gzip_static` входят в стандартную сборку nginx Debian/Ubuntu (проверка: `nginx -V`).

### 4. Применение

1. Выполните штатный релиз: `deploy.sh` применит миграцию (таблица `access_sessions`). До применения конфигурации nginx инстанс работает как раньше — без кэша и без пингов.
2. Скопируйте скрипт: `sudo install -m 0644 .docker-compose/nginx/heartbeat.js /var/www/teachloom/heartbeat.js` (из репозитория той же версии).
3. Один раз на сервер создайте `/etc/nginx/conf.d/teachloom-presentations-maps.conf` (шаг 1) и каталог `/var/cache/nginx` (шаг 2); для каждого инстанса добавьте зоны (шаг 2) и обновите `server` домена презентаций (шаг 3).
4. Проверьте и примените: `sudo nginx -t && sudo systemctl reload nginx`.
5. Проверьте: `curl -sI https://<домен презентаций>/_tl/heartbeat.js` → `200`; `curl -s -o /dev/null -w '%{http_code}' -X POST https://<домен презентаций>/<project>/_tl/ping` без cookie → `401`; ассет проекта с cookie ссылки отдаёт `X-TL-Auth-Cache: MISS`, затем `HIT`.
