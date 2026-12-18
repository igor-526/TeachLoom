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

Каждый запрос к файлу проекта SHALL предварительно проверяться подзапросом `auth_request` на `GET /project-accesses/verify` backend с передачей `X-Original-URI: $request_uri`, исходных `Cookie` и без тела запроса (`Content-Length ""`). Маршрут `GET /_auth/teacher` MUST проксироваться на `GET /teacher-entry/exchange$is_args$args` backend с `proxy_redirect off` и `proxy_intercept_errors on`.

#### Scenario: Успешная проверка доступа с установкой cookie ученика
- **WHEN** backend на `GET /project-accesses/verify` возвращает `200` и заголовок `Set-Cookie`
- **THEN** `nginx` отдаёт запрошенный статический файл и пробрасывает `Set-Cookie` клиенту с заголовком `Cache-Control: private, no-store`

#### Scenario: Успешный обмен тикета преподавателя
- **WHEN** браузер преподавателя открывает `/_auth/teacher?ticket=<valid>` и backend возвращает `302` с `Location: /<project_name>/` и `Set-Cookie: tl_teacher_session=...`
- **THEN** `nginx` передаёт клиенту `302`, относительный `Location` и `Set-Cookie` без подмены на внутренний адрес backend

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
