# teacher-auth-backend Specification

## Purpose

Определяет серверную систему доступа единственного преподавателя по паролю в TeachLoom: включение и отключение через переменные окружения, генерацию хеша пароля через `make be-hash-password`, stateless JWT-сессии в `HttpOnly` cookie, маршруты `/auth/*`, защиту бизнес-эндпоинтов, расширение контракта ошибок кодом `401` и CORS с поддержкой credentials.

## Requirements

### Requirement: Управление режимом парольной защиты через окружение

Backend SHALL читать настройки авторизации из переменных окружения (`services/backend/.env` через `env_file`, без секции `environment:` в `.docker-compose/docker-compose.backend.yml`). При отсутствии `TEACHER_PASSWORD_HASH` либо пустом или состоящем только из пробелов значении парольная защита MUST быть полностью отключена.

#### Scenario: Переменная хеша отсутствует
- **WHEN** приложение запускается без переменной `TEACHER_PASSWORD_HASH`
- **THEN** парольная защита отключена, а старт не требует `SECRET_KEY`

#### Scenario: Переменная хеша пустая или из пробелов
- **WHEN** задано `TEACHER_PASSWORD_HASH=""` или `TEACHER_PASSWORD_HASH="   "`
- **THEN** парольная защита отключена, как при отсутствии переменной

#### Scenario: Конфигурация Docker Compose без environment
- **WHEN** проверяется `.docker-compose/docker-compose.backend.yml`
- **THEN** у `backend-service` отсутствует секция `environment:`, а все переменные авторизации описаны в `services/backend/.env.example`

### Requirement: Валидация конфигурации при включённой защите

При непустом `TEACHER_PASSWORD_HASH` backend SHALL проверять корректность конфигурации на старте до обработки запросов. Значение `TEACHER_PASSWORD_HASH` MUST соответствовать формату `pbkdf2-sha256` (`$pbkdf2-sha256$<rounds>$<salt>$<digest>`), `SECRET_KEY` MUST быть непустым, а `JWT_ALGORITHM` MUST быть равен `HS256`.

#### Scenario: Отсутствует SECRET_KEY при включённой защите
- **WHEN** задан валидный `TEACHER_PASSWORD_HASH`, но `SECRET_KEY` отсутствует или пуст
- **THEN** валидация настроек завершается ошибкой запуска

#### Scenario: Некорректный формат хеша пароля
- **WHEN** задан `TEACHER_PASSWORD_HASH` в неверном формате (например повреждённый из-за неэкранированного `$`)
- **THEN** валидация настроек завершается ошибкой запуска без вывода самого значения хеша в тексте ошибки

#### Scenario: Слабый SECRET_KEY в production
- **WHEN** `ENVIRONMENT=production`, задан валидный `TEACHER_PASSWORD_HASH`, а `SECRET_KEY` равен небезопасному значению-заглушке
- **THEN** валидация настроек завершается ошибкой запуска

### Requirement: Проверка статуса авторизации

`GET /auth/status` SHALL быть публичным и возвращать `200` с JSON `{"enabled": <bool>, "authenticated": <bool>}` и заголовком `Cache-Control: no-store`. При отключённой защите ответ MUST быть `{"enabled": false, "authenticated": true}` вне зависимости от наличия или валидности cookie.

#### Scenario: Статус при отключённой защите
- **WHEN** парольная защита отключена и выполняется `GET /auth/status` без cookie или с невалидным `access_token`
- **THEN** ответ `200` с телом `{"enabled": false, "authenticated": true}`

#### Scenario: Статус с валидным access_token
- **WHEN** защита включена и выполняется `GET /auth/status` с действительной cookie `access_token`
- **THEN** ответ `200` с телом `{"enabled": true, "authenticated": true}`

#### Scenario: Статус без токена или с истёкшим access_token
- **WHEN** защита включена и `GET /auth/status` вызван без `access_token` либо с истёкшим/невалидным токеном
- **THEN** ответ `200` с телом `{"enabled": true, "authenticated": false}` без установки cookie

### Requirement: Вход преподавателя по паролю

`POST /auth/login` SHALL принимать JSON только с полем `password` (непустая строка, без поля логина). При верном пароле backend MUST возвращать `200 {"status": "ok"}`, заголовок `Cache-Control: no-store` и устанавливать `HttpOnly` cookie `access_token` и `refresh_token`.

#### Scenario: Успешный вход
- **WHEN** защита включена и в `POST /auth/login` передан верный `password`
- **THEN** ответ `200 {"status": "ok"}`, установлены cookie `access_token` и `refresh_token` с флагами `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` и `Secure` (по `AUTH_COOKIE_SECURE` или `not DEBUG`)

#### Scenario: Неверный пароль
- **WHEN** защита включена и в `POST /auth/login` передан неверный `password`
- **THEN** ответ `401` со строковым `detail`, cookie не устанавливаются

#### Scenario: Пустой или отсутствующий пароль
- **WHEN** в `POST /auth/login` не передано поле `password` или передана пустая строка
- **THEN** ответ `400` со строковым `detail`, без статуса `422`

#### Scenario: Вход при отключённой защите
- **WHEN** защита отключена и выполняется `POST /auth/login`
- **THEN** ответ `400` со строковым `detail` (`Авторизация по паролю отключена`), cookie не устанавливаются

### Requirement: Обновление и выход из сессии

`POST /auth/refresh` SHALL читать cookie `refresh_token`, проверять её подпись, срок действия, тип `refresh` и субъект `teacher`, и при успехе возвращать `200 {"status": "ok"}` с новой парой cookie `access_token` и `refresh_token`. `POST /auth/logout` SHALL быть идемпотентным, удалять обе cookie и возвращать `200 {"status": "ok"}`.

#### Scenario: Успешное обновление токенов
- **WHEN** защита включена и `POST /auth/refresh` вызван с валидной cookie `refresh_token`
- **THEN** ответ `200 {"status": "ok"}` с заголовком `Cache-Control: no-store` и обновлёнными cookie `access_token` и `refresh_token`

#### Scenario: Отсутствующий, невалидный или не того типа refresh_token
- **WHEN** защита включена и `POST /auth/refresh` вызван без `refresh_token`, с истёкшим/поддельным токеном либо с `access_token` вместо `refresh_token`
- **THEN** ответ `401` со строковым `detail`, новые cookie не устанавливаются

#### Scenario: Обновление при отключённой защите
- **WHEN** защита отключена и выполняется `POST /auth/refresh`
- **THEN** ответ `400` со строковым `detail` (`Авторизация по паролю отключена`)

#### Scenario: Выход из системы
- **WHEN** выполняется `POST /auth/logout` (при включённой или отключённой защите, с cookie или без)
- **THEN** ответ `200 {"status": "ok"}`, обе cookie `access_token` и `refresh_token` помечены к удалению с `Path=/`

### Requirement: Публичные и защищённые маршруты

Публичными SHALL оставаться `GET /health`, `GET /auth/status`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /docs`, `GET /redoc`, `GET /openapi.json` и preflight-запросы `OPTIONS`. Все защищённые бизнес-маршруты при включённой защите MUST требовать валидную cookie `access_token` (тип `access`, субъект `teacher`), а при отключённой — пропускать любой запрос.

#### Scenario: Доступ к защищённому маршруту при отключённой защите
- **WHEN** защита отключена и выполняется запрос к защищённому маршруту без cookie или с повреждённым токеном
- **THEN** доступ предоставляется в обычном режиме

#### Scenario: Отказ на защищённом маршруте без валидного токена
- **WHEN** защита включена и к защищённому маршруту отправлен запрос без `access_token`, с истёкшим токеном или с `refresh_token` вместо `access_token`
- **THEN** ответ `401` со строковым `detail` и заголовком `Cache-Control: no-store`

#### Scenario: Доступность healthcheck при включённой защите
- **WHEN** защита включена и выполняется `GET /health` без cookie
- **THEN** ответ `200 {"status": "ok"}`

### Requirement: Контракт ошибок 401 и отсутствие утечек

Ответы `401` SHALL соответствовать общей схеме ошибок `{"detail": "<строка>"}` без дополнительных полей, без `422` в OpenAPI и без traceback при любом `DEBUG`. В OpenAPI статус `401` MUST документироваться для `POST /auth/login`, `POST /auth/refresh` и защищённых маршрутов.

#### Scenario: Схема ошибки 401 и отсутствие секретов
- **WHEN** сервер возвращает `401` на неверный пароль или невалидный токен при `DEBUG=true` и `DEBUG=false`
- **THEN** тело ответа содержит ровно поле `detail` строкового типа и не содержит переданный пароль, хеш, токен или `SECRET_KEY`

#### Scenario: Отсутствие 422 в OpenAPI
- **WHEN** запрашивается `/openapi.json`
- **THEN** ни одна операция не содержит статус `422`, а схемы ошибок `400`, `401`, `404`, `500` содержат только обязательное строковое поле `detail`

### Requirement: CORS с поддержкой cookie

CORS-middleware backend SHALL разрешать передачу учётных данных (`allow_credentials=True`) для явно настроенных источников `CORS_ORIGINS`. Настройка wildcard `*` в `CORS_ORIGINS` MUST отклоняться валидацией настроек.

#### Scenario: Preflight и запрос с разрешённого origin
- **WHEN** браузер отправляет запрос с заголовком `Origin`, входящим в `CORS_ORIGINS`
- **THEN** ответ содержит `Access-Control-Allow-Origin` с этим источником и `Access-Control-Allow-Credentials: true`

#### Scenario: Запрет wildcard origin
- **WHEN** в `CORS_ORIGINS` передано значение `*` (отдельно или в списке)
- **THEN** валидация настроек завершается ошибкой запуска

### Requirement: Генерация хеша пароля через корневой Makefile

Корневой `Makefile` SHALL содержать `.PHONY`-цель `be-hash-password` без изменения `services/backend/Makefile`. Команда MUST запрашивать пароль интерактивно без отображения (через `getpass`, без аргументов CLI), отклонять пустую строку (`exit != 0` без вывода пароля) и вызывать `utils.security.hash_password` через `uv run --directory $(SERVICES_DIR)/backend --no-sync` с `PYTHONPATH=src`, выводя в `stdout` `TEACHER_PASSWORD_HASH='$pbkdf2-sha256$...'` в одинарных кавычках.

#### Scenario: Успешная генерация хеша
- **WHEN** запускается `make be-hash-password` и вводится непустой пароль
- **THEN** пароль не отображается при вводе, команда завершается с кодом `0`, `stdout` содержит `TEACHER_PASSWORD_HASH='$pbkdf2-sha256$...'` в одинарных кавычках, а хеш проходит проверку `verify_password`

#### Scenario: Отклонение пустого пароля
- **WHEN** запускается `make be-hash-password` и передаётся пустой пароль (`""`)
- **THEN** команда завершается с ненулевым кодом возврата и сообщением об ошибке в `stderr` без вывода пароля или хеша

#### Scenario: Сохранность services/backend/Makefile и модуля security
- **WHEN** проверяются `services/backend/Makefile` и `services/backend/src/utils/security.py`
- **THEN** `services/backend/Makefile` остаётся без изменений, а в `security.py` не добавлен блок `if __name__ == "__main__"`
