# presentations-nginx Specification

## Purpose

Определяет контракт сервиса `presentations-nginx` в `.docker-compose/docker-compose.infra.yml`: раздачу статических файлов презентаций с проверкой прав через `auth_request`, проксирование обмена одноразового тикета преподавателя, защиту служебных файлов и отдельную HTML-страницу отказа `401`.

## Requirements

### Requirement: Сервис presentations-nginx в infrastructure Compose

Контейнер `presentations-nginx` SHALL быть объявлен в `.docker-compose/docker-compose.infra.yml` в сети `teachloom_network` (запускается существующей командой `make infra` без изменения `Makefile`). Каталог `PROJECTS_PATH` MUST монтироваться с `read_only: true` и `create_host_path: false`, а порт публикации задаваться через `EXPOSE_PRESENTATIONS_PORT` (по умолчанию `8480`) в `.docker-compose/.env.example`.

#### Scenario: Запуск до старта backend-service
- **WHEN** выполняется `make infra` при ещё не запущенном `teachloom-backend-service`
- **THEN** `presentations-nginx` успешно стартует без ошибки `host not found in upstream` (за счёт динамического резолва через Docker DNS `127.0.0.11`)

#### Scenario: Сохранность файлов проекта
- **WHEN** проверяется конфигурация `presentations-nginx` в `.docker-compose/docker-compose.infra.yml`
- **THEN** `PROJECTS_PATH` смонтирован только для чтения (`read_only: true`), а `create_host_path` равен `false`

### Requirement: Проверка auth_request и обмен тикета преподавателя

Каждый запрос к файлу проекта SHALL предварительно проверяться подзапросом `auth_request` на `GET /project-accesses/verify` backend с передачей `X-Original-URI: $request_uri`, без тела (`Content-Length ""`) и только с cookie `tl_project_access` и `tl_teacher_session`, нормализованными из запроса клиента. Маршрут `GET /_auth/teacher` MUST проксироваться на `GET /teacher-entry/exchange$is_args$args` backend с `proxy_redirect off` и `proxy_intercept_errors on`.

#### Scenario: Успешная проверка доступа с установкой cookie ученика
- **WHEN** backend на `GET /project-accesses/verify` возвращает `200` и заголовок `Set-Cookie`
- **THEN** `nginx` отдаёт запрошенный статический файл и пробрасывает `Set-Cookie` клиенту с заголовком `Cache-Control: private, no-store`

#### Scenario: Успешный обмен тикета преподавателя
- **WHEN** браузер преподавателя открывает `/_auth/teacher?ticket=<valid>` и backend возвращает `302` с `Location: /<project_name>/` и `Set-Cookie: tl_teacher_session=...`
- **THEN** `nginx` передаёт клиенту `302`, относительный `Location` и `Set-Cookie` без подмены на внутренний адрес backend

#### Scenario: Посторонние cookie не передаются в проверку доступа
- **WHEN** браузер ученика отправляет к файлу проекта cookie `tl_project_access`, `tl_session` и сторонние cookie аналитики
- **THEN** подзапрос к `GET /project-accesses/verify` содержит только значения `tl_project_access` и `tl_teacher_session`, совпадающие с компонентами ключа кэша

### Requirement: Редирект каталога и защита служебных файлов

`presentations-nginx` SHALL перенаправлять запрос на `/<project_name>` без завершающего слеша на `/<project_name>/` (`302`, `absolute_redirect off`) с сохранением query-параметров (`?token=...`). Корень `/`, `/index.html`, любые файлы `meta.json`, скрытые файлы (`.*`) и листинг каталогов (`autoindex off`) MUST быть заблокированы (`404`) независимо от сессии.

#### Scenario: Открытие ссылки без завершающего слеша
- **WHEN** пользователь открывает `/eng_2026-12-17_glow_studio?token=abc`
- **THEN** `nginx` выполняет редирект `302` на `/eng_2026-12-17_glow_studio/?token=abc`

#### Scenario: Попытка скачать meta.json, корневой index.html или dotfile
- **WHEN** клиент (даже с валидной `tl_teacher_session`) запрашивает `/`, `/index.html`, `/eng_2026-12-17_glow_studio/meta.json` или `/.env`
- **THEN** `nginx` возвращает `404`

### Requirement: Отдельная страница отказа в доступе (401)

При ответе `401` от `auth_request` либо `400`/`401` от `/_auth/teacher` `presentations-nginx` SHALL отдавать автономную статическую страницу `.docker-compose/nginx/401.html` (`/_errors/401.html`) со статусом `401` и `Cache-Control: no-store`. Страница MUST понятно и без технического жаргона объяснять ученику, что доступа нет, просить обратиться к преподавателю за новой ссылкой и NOT раскрывать URL или домен TeachLoom.

#### Scenario: Отображение страницы отказа ученику
- **WHEN** ученик открывает истёкшую/удалённую ссылку либо чистую ссылку преподавателя без cookie
- **THEN** браузер получает HTTP `401` и понятную HTML-страницу на русском языке с заголовком об отсутствии доступа к презентации, кратким пояснением возможных причин (срок действия ссылки истёк, доступ закрыт или ссылка открыта не полностью) и просьбой обратиться к преподавателю за новой ссылкой
- **AND** в видимом тексте отсутствуют технические термины и коды (`401`, `Unauthorized`, `nginx`, `cookie`, `token`), а также нет редиректа и упоминания URL TeachLoom

#### Scenario: Отказ по использованному тикету преподавателя
- **WHEN** открывается `/_auth/teacher?ticket=<used>`
- **THEN** браузер получает HTTP `401` и ту же HTML-страницу отказа с `Cache-Control: no-store`

### Requirement: Кэширование результата проверки доступа

`presentations-nginx` SHALL кэшировать ответы `/_auth/verify` в `proxy_cache` не дольше 5 минут по ключу из имени проекта (первый сегмент исходного URI), значения cookie `tl_project_access` и значения cookie `tl_teacher_session`. В кэш MUST попадать только ответы `200`; срок MUST ограничиваться заголовком `X-Accel-Expires` от backend. Запросы с `token` в query MUST обходить кэш.

#### Scenario: Повторные ассеты проекта не доходят до backend
- **WHEN** ученик с валидной cookie `tl_project_access` загружает страницу проекта и затем в течение 5 минут запрашивает её `css/`, `js/` и `assets/`
- **THEN** backend получает не более одного запроса проверки на ключ кэша, остальные решения берутся из кэша nginx

#### Scenario: Первый вход по токену не кэшируется
- **WHEN** ученик открывает `/<project>/?token=<valid>`
- **THEN** подзапрос проверки обходит кэш, backend выдаёт `Set-Cookie: tl_project_access=...`, и этот ответ не сохраняется в кэше

#### Scenario: Отказ не кэшируется
- **WHEN** backend отвечает на проверку `401`
- **THEN** ответ не сохраняется в кэше, и следующий запрос с тем же ключом снова проверяется backend

#### Scenario: Временная ссылка не переживает свой срок в кэше
- **WHEN** backend отвечает `200` с `X-Accel-Expires: 40` для ссылки, истекающей через 40 секунд
- **THEN** кэшированное решение действует не дольше 40 секунд, после чего запрос снова проверяется backend и получает `401`

#### Scenario: Отозванная ссылка перестаёт работать не позднее 5 минут
- **WHEN** преподаватель отзывает ссылку, решение по которой уже лежит в кэше
- **THEN** ученик может открывать файлы проекта не дольше 5 минут от момента кэширования, после чего получает `401` и страницу отказа

### Requirement: Каталог кэша проверки доступа

Каталог `proxy_cache` проверки доступа SHALL объявляться в конфигурации nginx внутри контейнера (`/var/cache/nginx/...`) с ограничением размера и временем неактивности записей не меньше 5 минут. Конфигурация MUST проходить `nginx -t`, а кэш MUST NOT требовать изменения `Makefile` или монтирования тома.

#### Scenario: Проверка синтаксиса конфигурации с кэшем
- **WHEN** после обновления конфигурации выполняется `docker exec teachloom-presentations-nginx nginx -t`
- **THEN** команда завершается с exit code `0`, а каталог кэша создаётся nginx автоматически

### Requirement: Проксирование пинга присутствия ученика

`presentations-nginx` SHALL принимать `POST /<project>/_tl/ping` и проксировать его на `POST /access-sessions/ping` backend без `auth_request`, без `proxy_cache` и без тела, передавая `X-Original-URI: $request_uri`, `X-Real-IP: $remote_addr`, `User-Agent` и исходный `Cookie`. Ответ backend (включая `Set-Cookie`) MUST передаваться клиенту без подмены. Методы, отличные от `POST`, MUST отклоняться.

#### Scenario: Пинг ученика доходит до backend
- **WHEN** браузер ученика отправляет `POST /eng_2026-12-17_glow_studio/_tl/ping` с cookie `tl_project_access`
- **THEN** backend получает `POST /access-sessions/ping` с `X-Original-URI: /eng_2026-12-17_glow_studio/_tl/ping`, `X-Real-IP` клиента, его `User-Agent` и cookie, а клиент получает ответ backend вместе с `Set-Cookie: tl_session=...`

#### Scenario: Пинг не проходит через проверку доступа и кэш
- **WHEN** выполняется пинг без cookie доступа
- **THEN** nginx не вызывает `/_auth/verify`, не отвечает `204` самостоятельно и возвращает клиенту ответ backend `401` со строковым `detail`

#### Scenario: Неверный метод пинга
- **WHEN** клиент отправляет `GET /<project>/_tl/ping`
- **THEN** nginx отклоняет запрос без обращения к backend

### Requirement: Ограничение частоты пингов

`presentations-nginx` SHALL ограничивать частоту запросов `/<project>/_tl/ping` через `limit_req` по IP клиента (не более 60 запросов в минуту с небольшим `burst`), отвечая на превышение `429` без обращения к backend.

#### Scenario: Спам пингами с одного адреса
- **WHEN** с одного IP за короткое время отправляется больше разрешённого числа пингов
- **THEN** лишние запросы получают `429`, а backend и БД их не обрабатывают

### Requirement: Зарезервированное имя проекта _tl

Префикс `/_tl` SHALL быть зарезервирован за служебными ресурсами TeachLoom: `/_tl`, `/_tl/` и любые `/_tl/*`, кроме `/_tl/heartbeat.js`, MUST отвечать `404` без `auth_request` и без редиректа, поэтому каталог проекта с именем `_tl` не открывается ни при каких cookie.

#### Scenario: Попытка открыть проект _tl
- **WHEN** клиент с валидной `tl_teacher_session` запрашивает `/_tl`, `/_tl/`, `/_tl/index.html` или `/_tl/_tl/ping`
- **THEN** nginx возвращает `404`
