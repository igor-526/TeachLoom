## RENAMED Requirements

- FROM: `### Requirement: Удаление доступа по UUID`
- TO: `### Requirement: Отзыв доступа по UUID`

## MODIFIED Requirements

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

## ADDED Requirements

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
