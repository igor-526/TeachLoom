# Spec Delta

## MODIFIED Requirements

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
