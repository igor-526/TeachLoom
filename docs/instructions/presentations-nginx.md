# Раздача презентаций (`presentations-nginx`)

Сервис `presentations-nginx` (`nginx:1.27-alpine`) раздаёт статические каталоги презентаций с проверкой прав доступа через `auth_request` на backend TeachLoom. Он описан в `.docker-compose/docker-compose.infra.yml` и запускается вместе с PostgreSQL командой `make infra`.

## Конфигурация

1. Скопируйте `.docker-compose/.env.example` в `.docker-compose/.env` (если файл ещё не создан) и при необходимости укажите:
   - `EXPOSE_PRESENTATIONS_PORT` — локальный порт публикации `presentations-nginx` (по умолчанию `8480`);
   - `PROJECTS_PATH` — путь к каталогу с презентациями на хосте (по умолчанию `/srv/PresentationMaster/output`).
2. **Важно:** значение `PROJECTS_PATH` в `.docker-compose/.env` должно совпадать с `PROJECTS_PATH` в `services/backend/.env`.
3. В `services/backend/.env` задайте:
   - `PRESENTATIONS_BASE_URL` — публичный базовый URL презентаций (для локальной проверки подходит дефолт `http://127.0.0.1:8480`, в production — например `https://slides.example.com`);
   - `TEACHER_TICKET_TTL_SECONDS` — время жизни одноразового тикета входа преподавателя в секундах (по умолчанию `60`, диапазон `10..600`).

> Фронтенд не хранит `PRESENTATIONS_BASE_URL` и не собирает ссылки самостоятельно: при смене URL достаточно обновить `services/backend/.env` и перезапустить backend (`make be`).

## Запуск и порядок старта

```sh
make infra
```

Конфиг `.docker-compose/nginx/presentations.conf` использует динамический DNS-резолвер Docker (`resolver 127.0.0.11 valid=10s ipv6=off`) и переменную `$backend_upstream`, поэтому `presentations-nginx` успешно запускается **до** старта `backend-service`.

Проверить синтаксис конфигурации внутри контейнера:

```sh
docker exec teachloom-presentations-nginx nginx -t
```

## Безопасность и маршрутизация

- Корень `/`, общий `/index.html`, любые файлы `meta.json` и скрытые файлы (`.*`) всегда возвращают `404`.
- Запросы вида `/<project>` перенаправляются (`302`) на `/<project>/` с сохранением query-параметров (`?token=...`).
- `/_auth/teacher` проксирует обмен одноразового тикета на `GET /teacher-entry/exchange` backend, устанавливает host-only cookie `tl_teacher_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, без `Domain`) и перенаправляет на `/<encoded_project_name>/`. При неверном/повторном/истёкшем тикете возвращается `401` со страницей `.docker-compose/nginx/401.html`.
- `/_auth/verify` (внутренний subrequest `auth_request`) вызывает `GET /project-accesses/verify` с заголовком `X-Original-URI` и только двумя cookie клиента — `tl_project_access` и `tl_teacher_session` в нормализованном виде (посторонние и дублирующиеся cookie в backend не передаются). При входе ученика по `?token=` возвращается host-only cookie `tl_project_access` с `Path=/<encoded_project_name>/`, чтобы вложенные `css/`, `js/` и `assets/` открывались автоматически и не конфликтовали между проектами. Решения проверки кэшируются — см. «Кэш проверки доступа».
- Ответы со статикой отдаются с `Cache-Control: private, no-store`.
- При отказе (`401`) отдаётся автономная адаптивная страница `.docker-compose/nginx/401.html` без внешних ресурсов, без технических терминов и без упоминания URL TeachLoom.
- Префикс `/_tl` зарезервирован за служебными маршрутами TeachLoom: `/_tl`, `/_tl/` и любые пути под ним, кроме `/_tl/heartbeat.js`, возвращают `404` (локация `^~ /_tl/` останавливает поиск regex, поэтому `/_tl/_tl/ping` и `/_tl/index.html` тоже дают `404`). Проект с именем `_tl` не открывается ни при каких cookie; backend дополнительно отказывает в проверке для этого имени (`401`).

## Кэш проверки доступа

Каждый ассет презентации проходит `auth_request`, поэтому решения `/_auth/verify` кэшируются в nginx (`proxy_cache tl_auth`):

- **Ключ** — `"$tl_project|$cookie_tl_project_access|$cookie_tl_teacher_session"`: первый сегмент исходного URI (имя проекта) и значения двух cookie, а не весь заголовок `Cookie`. Разные URL-кодировки одного имени дают лишь лишние промахи, а не ложные попадания.
- **Кэшируется только `200`** (`proxy_cache_valid 200 5m`). Ответ `401` содержит `Cache-Control: no-store` и не кэшируется.
- **Срок** задаёт backend заголовком `X-Accel-Expires` в успешном ответе `verify`: `300` с для преподавателя и бессрочной ссылки, `min(300, секунд до истечения)` для временной ссылки, `0` для входа по `?token=`. `X-Accel-Expires` приоритетнее `proxy_cache_valid` и `Cache-Control` ответа backend, поэтому временная ссылка не живёт в кэше дольше своего срока.
- **Вход по `?token=`** не читает и не пишет кэш (`proxy_cache_bypass`/`proxy_no_cache` по `$tl_has_token`); ответ с `Set-Cookie` nginx тоже не кэширует.
- **`proxy_cache_lock`**: первая загрузка страницы с десятками ассетов даёт один запрос к backend на ключ.
- **Диагностика:** ответы `location /` содержат заголовок `X-TL-Auth-Cache` со значением `MISS`, `HIT`, `BYPASS` или `EXPIRED` (данных не раскрывает).
- **Каталог кэша** `/var/cache/nginx/tl_auth` создаётся nginx при старте контейнера; том не нужен, кэш эфемерен и безопасно теряется при пересоздании контейнера.

> **Задержка отзыва.** Отозванная или истёкшая ссылка может открываться ещё **до 5 минут** — пока в кэше nginx лежит прежнее решение `200`. Это принятое ограничение; прямой вызов `GET /project-accesses/verify` отказывает сразу. Чтобы сбросить кэш немедленно, перезапустите контейнер: `docker restart teachloom-presentations-nginx`.

## Heartbeat и сессии просмотра

- **Скрипт** `.docker-compose/nginx/heartbeat.js` смонтирован read-only в `/usr/share/nginx/html/heartbeat.js` и отдаётся по `GET /_tl/heartbeat.js` **без** `auth_request` с `Cache-Control: public, max-age=3600`.
- **Внедрение:** в `location /` единственное правило `sub_filter '</html>' '<script src="/_tl/heartbeat.js" defer></script></html>'` (`sub_filter_once on`) вставляет тег непосредственно перед закрывающим `</html>`; файлы презентаций не меняются. Якорь — `</html>`, потому что HTML5 позволяет опускать `</head>` и `</body>`, и PresentationMaster их не пишет: `</html>` — единственный закрывающий тег, который есть во всех презентациях. Парсер помещает скрипт в `body` (и после явного `</body>` тоже), а `defer` выполняет его после разбора страницы. Второе правило (например, для `</body>`) не добавляйте: `sub_filter_once` действует на каждую строку отдельно, и страница с обоими тегами получит скрипт дважды. Сопоставление идёт без учёта регистра (`</HTML>` тоже покрыт и в ответе заменяется на `</html>`), `sub_filter_types` по умолчанию — только `text/html`. `gzip_static off` выключен явно: `sub_filter` не видит предсжатые файлы.
- **Ограничения внедрения:** HTML без `</html>` скрипт не получает, и сессии такой страницы не учитываются. Если `</html>` встречается раньше настоящего тега внутри инлайн-скрипта или строки, тег окажется там и может сломать этот инлайн-скрипт (в текущих презентациях `</html>` встречается ровно один раз, файлы `.js` подстановку не проходят); повторный запуск heartbeat блокируется флагом `window.__tlHeartbeat`.
- **Поведение скрипта:** первый пинг сразу, далее раз в 60 с, только при видимой вкладке (`visibilitychange`) и не во фрейме; ответ `401` останавливает пинги до перезагрузки страницы, остальные ошибки (`429`, `5xx`, сеть) игнорируются без вывода в консоль.
- **Пинг** `POST /<project>/_tl/ping` (первая regex-локация) проксируется на `POST /access-sessions/ping` backend без `auth_request`, без кэша и без тела; передаются `X-Original-URI`, `X-Real-IP` (`$remote_addr`, перезаписывает заголовок клиента), `User-Agent` и cookie. Другие методы получают `403` (`limit_except POST`). Backend проверяет cookie ссылки, выдаёт cookie сессии `tl_session` (`Path=/<encoded_project_name>/`) и записывает сессию в PostgreSQL.
- **Ограничение частоты:** `limit_req zone=tl_ping` — 60 пингов в минуту на IP с `burst=30 nodelay`; превышение даёт `429`. Класс за одним NAT при одновременном открытии укладывается в `burst`, пропущенный пинг повторяется через 60 с.
- **Реальный IP:** если перед Docker nginx стоит внешний reverse proxy, `$remote_addr` — это адрес прокси: все ученики попадут в одну зону `limit_req`, а в сессиях будет IP прокси. В таком случае настройте `real_ip_header X-Forwarded-For` и `set_real_ip_from <адрес прокси>` (модуль `ngx_http_realip_module`) либо обслуживайте домен презентаций системным nginx (см. `docs/instructions/deploy.md`).

## Внешний reverse proxy (production, HTTPS)

В production TeachLoom и презентации размещаются на разных поддоменах одного корневого домена без префикса пути (например, `https://app.example.com` и `https://slides.example.com`).

Пример минимального `server`-блока для внешнего nginx (HTTPS-терминация и сертификаты настраиваются отдельно):

```nginx
server {
    listen 443 ssl http2;
    server_name slides.example.com;

    # ssl_certificate ...;
    # ssl_certificate_key ...;

    location / {
        proxy_pass http://127.0.0.1:8480;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Опциональные настройки

- **Префикс пути:** при необходимости разместить презентации под префиксом (например, `https://example.com/slides/`) укажите его в `PRESENTATIONS_BASE_URL` и настройте `proxy_redirect / /slides/;` и `proxy_cookie_path / /slides/;` на внешнем reverse proxy.
