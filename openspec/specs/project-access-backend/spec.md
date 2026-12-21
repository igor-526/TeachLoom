# project-access-backend Specification

## Purpose

Определяет серверный контракт хранения, управления и проверки доступов к проектам (презентациям): настройку `PRESENTATIONS_BASE_URL`, таблицы `project_accesses` и `teacher_entry_tickets` в PostgreSQL, защищённые маршруты списка/создания/удаления ссылок учеников, доменно-независимый вход преподавателя через одноразовый тикет и endpoint проверки `nginx auth_request`.

## Requirements

### Requirement: Конфигурация базового URL презентаций и тикетов

Backend SHALL читать `PRESENTATIONS_BASE_URL` (по умолчанию `http://127.0.0.1:8480`) и `TEACHER_TICKET_TTL_SECONDS` (по умолчанию `60`, диапазон `10..600`) из `services/backend/.env` без секции `environment:` в `.docker-compose/docker-compose.backend.yml`. `PRESENTATIONS_BASE_URL` MUST начинаться с `http://` или `https://`, иметь непустой хост и нормализоваться без завершающих `/`.

#### Scenario: Валидация корректного и некорректного URL
- **WHEN** задан `PRESENTATIONS_BASE_URL=https://slides.example.com/`
- **THEN** значение нормализуется в `https://slides.example.com`
- **AND** при пустом значении или схеме, отличной от `http`/`https`, валидация настроек отклоняет запуск

#### Scenario: Смена URL без миграции БД
- **WHEN** `PRESENTATIONS_BASE_URL` меняется в `.env` и backend перезапускается
- **THEN** все возвращаемые ссылки для уже существующих доступов и проектов автоматически используют новый базовый URL

### Requirement: Хранение ссылок доступа и тикетов в базе данных

Backend SHALL хранить доступы учеников в PostgreSQL (`project_accesses`: UUID `id`, `project_name`, опциональное `name`, уникальный криптостойкий URL-safe `token`, `created_at` и опциональный `expires_at` в UTC). Истёкшие записи MUST сохраняться для истории без автоудаления. Одноразовые тикеты преподавателя MUST храниться отдельно в `teacher_entry_tickets` только в виде SHA-256 хеша с `project_name`, `expires_at` и `used_at`.

#### Scenario: Сохранение временного и бессрочного доступа
- **WHEN** преподаватель создаёт доступ с `duration_hours: 24` либо с `name: "   "` и `duration_hours: null`
- **THEN** в первом случае сохраняется `expires_at = created_at + 24 часа` (UTC), во втором — `name: null` и `expires_at: null`

#### Scenario: Миграция схемы БД
- **WHEN** выполняется миграция Alembic на текущей базе данных
- **THEN** обе таблицы и индексы (включая уникальность `token` и `ticket_hash`) создаются без ошибок и поддерживают откат

### Requirement: Просмотр активных и создание доступов проекта

`GET /projects/{project_name}/accesses` SHALL возвращать `200` со списком активных доступов (`expires_at IS NULL OR expires_at > now()`), новых сверху. `POST /projects/{project_name}/accesses` SHALL принимать `{"name": str | null, "duration_hours": int | null}` и возвращать `200`. Запись MUST содержать `id`, `project_name`, `name`, `url`, `created_at`, `expires_at` (без `token`); даты MUST сериализоваться в UTC с `Z`. Оба маршрута MUST требовать авторизацию и `Cache-Control: no-store`.

#### Scenario: Истёкшие доступы скрыты из списка, но остаются в БД
- **WHEN** у проекта есть один активный, один бессрочный и один истёкший доступ, и преподаватель запрашивает `GET /projects/{project_name}/accesses`
- **THEN** ответ `200` содержит только активный и бессрочный доступы (новые сверху) с готовым полем `url` вида `<PRESENTATIONS_BASE_URL>/<encoded_project_name>/?token=<token>`, а истёкшая запись остаётся в таблице БД

#### Scenario: Даты доступа нормализуются в UTC с Z
- **WHEN** запись доступа возвращается из `GET /projects/{project_name}/accesses` или `POST /projects/{project_name}/accesses`, даже если в источнике присутствовало ненулевое смещение часового пояса
- **THEN** `created_at` и непустой `expires_at` в JSON представлены в UTC с суффиксом `Z`

#### Scenario: Создание доступа для несуществующего проекта
- **WHEN** преподаватель отправляет `POST /projects/missing_project/accesses`
- **THEN** ответ `404` со строковым `detail`, запись в БД не создаётся

#### Scenario: Некорректные параметры создания
- **WHEN** передано `duration_hours <= 0`, `duration_hours > 87600` либо недопустимое `project_name` (`/`, `\`, `.`, `..`, нулевой байт)
- **THEN** ответ `400` со строковым `detail`, запись в БД не создаётся

#### Scenario: Отказ неавторизованному запросу при включённой защите
- **WHEN** парольная защита включена и запрос выполнен без валидной сессии преподавателя
- **THEN** ответ `401` со строковым `detail`

### Requirement: Отзыв доступа по UUID

`DELETE /project-accesses/{access_id}` SHALL принимать UUID доступа и отзывать его: запись MUST оставаться в БД, а `expires_at` выставляться на текущий момент (UTC); ответ `200` с телом `{"status": "ok"}`. Маршрут MUST требовать авторизацию преподавателя и возвращать `404` со строковым `detail`, если запись не найдена или уже истекла (в том числе отозвана ранее).

#### Scenario: Успешный отзыв доступа
- **WHEN** авторизованный преподаватель отправляет `DELETE /project-accesses/{access_id}` для активной записи
- **THEN** ответ `200 {"status": "ok"}`, запись остаётся в таблице с `expires_at` ≈ моменту запроса, ссылка исчезает из `GET /projects/{project_name}/accesses`, а прямая проверка этого токена в `GET /project-accesses/verify` возвращает `401`

#### Scenario: Повторный отзыв или отзыв истёкшей ссылки
- **WHEN** `DELETE /project-accesses/{access_id}` отправляется для уже отозванной или естественно истёкшей записи
- **THEN** ответ `404` со строковым `detail`, как для несуществующей записи, а `expires_at` не меняется

#### Scenario: Несуществующий или некорректный UUID
- **WHEN** передан несуществующий UUID либо строка не в формате UUID
- **THEN** возвращается `404` для несуществующего UUID и `400` для невалидного формата, оба со строковым `detail`

### Requirement: Доменно-независимый вход преподавателя через одноразовый тикет

`POST /projects/{project_name}/teacher-entry` SHALL требовать авторизацию, проверять существование проекта и возвращать `200 {"url": "..."}` с `Cache-Control: no-store`: URL обмена тикета при включённой защите или чистый URL проекта при отключённой. `GET /teacher-entry/exchange` SHALL атомарно погашать тикет, выставлять host-only cookie `tl_teacher_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`) и отвечать `302` на `/<encoded_project_name>/`.

#### Scenario: Успешный обмен одноразового тикета
- **WHEN** при включённой защите преподаватель вызывает `POST /projects/{project_name}/teacher-entry` (получая `<PRESENTATIONS_BASE_URL>/_auth/teacher?ticket=<valid>`), а затем до истечения TTL выполняется `GET /teacher-entry/exchange?ticket=<valid>`
- **THEN** тикет помечается использованным (`used_at`), ответ `302` содержит `Location: /<encoded_project_name>/`, `Cache-Control: no-store` и host-only `Set-Cookie: tl_teacher_session=...` (без атрибута `Domain`)

#### Scenario: Повторный, истёкший или неверный тикет
- **WHEN** вызывается `GET /teacher-entry/exchange` без `ticket`, с уже использованным, истёкшим или несуществующим тикетом
- **THEN** ответ `401` со строковым `detail`, cookie не устанавливается

#### Scenario: Вход при отключённой парольной защите
- **WHEN** `TEACHER_PASSWORD_HASH` не задан и вызывается `POST /projects/{project_name}/teacher-entry`
- **THEN** ответ `200` возвращает чистый URL `<PRESENTATIONS_BASE_URL>/<encoded_project_name>/` без создания тикета в БД

#### Scenario: Несуществующий проект при создании входа
- **WHEN** вызывается `POST /projects/missing_project/teacher-entry`
- **THEN** ответ `404` со строковым `detail`, тикет не создаётся

### Requirement: Проверка доступа для nginx auth_request

`GET /project-accesses/verify` SHALL принимать исходный URI из `X-Original-URI` и cookie `tl_teacher_session` / `tl_project_access`, возвращая `200 {"status": "ok"}` при наличии права либо `401` со строковым `detail` при отказе, всегда с `Cache-Control: no-store`. При передаче валидного `?token=` ученика ответ MUST устанавливать host-only cookie `tl_project_access` с `Path=/<encoded_project_name>/`, `HttpOnly` и `SameSite=Lax`.

#### Scenario: Доступ преподавателя по cookie tl_teacher_session или при отключённой защите
- **WHEN** `X-Original-URI` равен `/eng_2026-12-17_glow_studio/` и запрос содержит валидную cookie `tl_teacher_session` (либо парольная защита отключена)
- **THEN** ответ `200 {"status": "ok"}` без установки cookie `tl_project_access`

#### Scenario: Первичное открытие проекта учеником по токену и последующий ассет по cookie
- **WHEN** `X-Original-URI` равен `/eng_2026-12-17_glow_studio/?token=<valid>` для этого же активного доступа
- **THEN** ответ `200 {"status": "ok"}` и устанавливается host-only cookie `tl_project_access=<valid>` с `Path=/eng_2026-12-17_glow_studio/`
- **AND** последующий запрос `/eng_2026-12-17_glow_studio/assets/1.jpg` с этой cookie возвращает `200 {"status": "ok"}`

#### Scenario: Вход по токену сразу после создания ссылки
- **WHEN** преподаватель получил ответ `POST /projects/{project_name}/accesses` с новым токеном, и без паузы выполняется проверка `X-Original-URI` `/<project>/?token=<новый токен>`
- **THEN** ответ `200 {"status": "ok"}` с установкой cookie `tl_project_access`, а не `401`

#### Scenario: Отказ по чистой ссылке без cookie, чужому, истёкшему или удалённому токену
- **WHEN** при включённой защите передан запрос без cookie/токена (включая скопированную чистую ссылку преподавателя), токен другого проекта, истёкший или отозванный (ранее — удалённый) токен
- **THEN** ответ `401` со строковым `detail` без установки cookie

#### Scenario: Запрещённые пути в X-Original-URI
- **WHEN** `X-Original-URI` отсутствует, указывает на `/`, `/index.html`, любой `meta.json`, скрытый файл (`.*`), зарезервированный проект `_tl` или содержит сегменты `.` / `..`
- **THEN** ответ `401` со строковым `detail` даже при валидной `tl_teacher_session` или отключённой защите

### Requirement: Контракт OpenAPI и отсутствие traceback

Новые маршруты доступов SHALL документировать в OpenAPI ответы `200`, `400`, `401`, `404`, `500` (для `GET /teacher-entry/exchange` — `302` вместо `200`) без статуса `422` и без traceback при любом `DEBUG`. Все ошибки MUST использовать схему `{"detail": "<string>"}`, а внутренние проекции MUST отсутствовать в `components.schemas`.

#### Scenario: Чистота OpenAPI-схемы
- **WHEN** запрашивается `/openapi.json`
- **THEN** новые маршруты не содержат `422`, все ошибки содержат только строковое поле `detail`, а `ProjectAccessCookieGrant` отсутствует в `components.schemas`

### Requirement: Время кэширования решения проверки доступа

Успешный ответ `GET /project-accesses/verify` SHALL содержать `X-Accel-Expires` в целых секундах: `300` для преподавателя и бессрочной ссылки, `min(300, floor(секунд до expires_at))` для временной ссылки по cookie и `0` для ответа с `Set-Cookie` по `?token=`. Ответ `401` MUST NOT содержать `X-Accel-Expires`.

#### Scenario: Временная ссылка истекает раньше 5 минут
- **WHEN** ученик проверяется по cookie ссылки, до истечения которой осталось 40,7 секунды
- **THEN** ответ `200` содержит `X-Accel-Expires: 40`

#### Scenario: Бессрочная ссылка и преподаватель
- **WHEN** проверяется ученик по cookie бессрочной ссылки либо преподаватель с валидной `tl_teacher_session`
- **THEN** ответ `200` содержит `X-Accel-Expires: 300`

#### Scenario: Первый вход по токену и отказ
- **WHEN** проверяется запрос с валидным `?token=` либо проверка завершается отказом
- **THEN** ответ по токену содержит `X-Accel-Expires: 0` и `Set-Cookie`, а ответ `401` не содержит `X-Accel-Expires`
