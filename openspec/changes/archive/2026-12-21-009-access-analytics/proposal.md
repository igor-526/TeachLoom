# Proposal

## Why

Сейчас каждый запрос к статике презентации (html, css, js, картинки) уходит через `auth_request` на backend, который каждый раз ищет токен в PostgreSQL, а преподаватель не видит, кто, когда, с какого IP и как долго смотрел выданную ссылку. Нужно снизить нагрузку на backend от проверки доступа и собирать статистику посещений учеников в PostgreSQL (без Redis) с наглядным графиком на frontend.

## What Changes

- **nginx (Docker `presentations-nginx` и системный nginx прода):**
  - Кэш ответа `/_auth/verify` через `proxy_cache` до 5 минут с ключом «проект + `tl_project_access` + `tl_teacher_session`»; кэшируются только `200`, первый вход по `?token=` и `401` не кэшируются. В подзапрос проверки передаются только эти две cookie.
  - Общий скрипт `/_tl/heartbeat.js` отдаётся без `auth_request` и внедряется через `sub_filter` перед закрывающим `</html>` в каждый HTML-ответ презентации (`gzip_static` выключен): страницы PresentationMaster не содержат `</body>` и `</head>`, которые HTML5 позволяет опускать.
  - `POST /<проект>/_tl/ping` проксируется на новый endpoint backend без кэша и без `auth_request`, с `limit_req`, передачей `X-Original-URI`, `X-Real-IP`, `User-Agent` и cookie.
  - Имя проекта `_tl` зарезервировано: `/_tl` и `/_tl/*` (кроме скрипта) отвечают `404`.
  - Каталог кэша настраивается и в Docker, и в инструкции деплоя.
- **Backend:**
  - `GET /project-accesses/verify` отдаёт `X-Accel-Expires` = min(300, секунд до истечения ссылки); при выдаче cookie по `?token=` — `0`.
  - **BREAKING (поведение):** `DELETE /project-accesses/{access_id}` больше не удаляет запись, а отзывает доступ (`expires_at = now`); отзыв уже истёкшей ссылки возвращает `404`, как раньше удаление несуществующей. Отозванная ссылка может открываться ещё до 5 минут из-за кэша nginx — это принято.
  - Новая таблица `access_sessions` (миграция Alembic) и endpoint пинга: cookie `tl_session` (UUID, `Path=/<проект>/`), TTL сессии 30 минут от последнего пинга (`ACCESS_SESSION_TTL_MINUTES` в `.env`), визиты преподавателя не записываются, хранение бессрочное.
  - Новый защищённый `GET /projects/{project_name}/access-sessions?from=&to=` — сессии всех ссылок проекта за период, включая истёкшие и отозванные.
  - Транзакция БД фиксируется до отправки ответа (`Depends(get_session, scope="function")` в фабриках репозиториев): вход по ссылке сразу после её выдачи и быстрый повторный пинг видят зафиксированные данные; сбой фиксации даёт `500` вместо ложного `200`.
- **Frontend:**
  - В Drawer «Доступы» тексты «Удалить» заменяются на «Отозвать доступ» с предупреждением о задержке до 5 минут.
  - Кнопка «Статистика» открывает модальное окно с выбором периода (по умолчанию 7 дней) и диаграммой Ганта на `recharts`; пустое состояние; даты через общий форматтер из 008; сессия короче минуты — «меньше минуты».
- **Frontend E2E (исправление):** при падении Playwright-теста значения cookie преподавателя и пароля не попадают в вывод и `services/frontend/test-results/**`: ошибки запросов `request` и ввода пароля маскируются, поле пароля очищается перед снимком страницы, trace/screenshot/video выключены.
- **Документация:** исправляется утверждение о мгновенном отзыве, описываются кэш, heartbeat, пинг и настройка системного nginx.

## Capabilities

### New Capabilities
- `presentations-heartbeat`: клиентский скрипт присутствия ученика в презентации — раздача и внедрение nginx, расписание пингов, условия видимости и фреймов.
- `access-sessions-backend`: приём пингов, учёт сессий просмотра учеников в PostgreSQL и выдача списка сессий проекта за период.
- `access-analytics-frontend`: модальное окно «Статистика» с выбором периода и диаграммой Ганта сессий по ссылкам доступа.

### Modified Capabilities
- `presentations-nginx`: кэширование `auth_request`, ограниченная передача cookie в проверку, проксирование пинга с `limit_req`, резерв имени `_tl`.
- `project-access-backend`: отзыв доступа вместо удаления записи, заголовок `X-Accel-Expires` в проверке доступа, отказ для проекта `_tl`.
- `project-access-frontend`: формулировки отзыва доступа и кнопка «Статистика» в Drawer «Доступы».
- `deploy-cicd`: системный nginx прода с каталогом кэша, скриптом heartbeat и проксированием пинга.
- `backend-http-foundation`: транзакция БД HTTP-запроса фиксируется до отправки ответа (одна сессия на запрос, `500` при сбое фиксации).
- `local-runtime-orchestration`: вывод и артефакты упавшего Playwright E2E не содержат значений секретов (cookie, токены, пароль).

## Impact

- **nginx:** `.docker-compose/nginx/presentations.conf`, новый `.docker-compose/nginx/heartbeat.js`, монтирование скрипта в `.docker-compose/docker-compose.infra.yml`; для прода — инструкция `docs/instructions/deploy.md` (применение на сервере выполняется вручную вне репозитория).
- **Backend (`services/backend`):** новая таблица и миграция `20261221_0003`, новые Entity/репозиторий/протокол/сервис/маршруты сессий, изменения `ProjectAccessService`, маршрутов доступов, `settings.py`, `.env.example`, тестов.
- **Frontend (`services/frontend`):** новые зависимости `recharts` и `react-is`, новые типы/сервис/хук/компоненты статистики, изменения Drawer «Доступы» и `ProjectsScreen`; E2E-инфраструктура: `e2e/support/{redaction,redaction.test,fixtures}.ts`, `e2e/smoke.spec.ts`, `playwright.config.ts`, `vitest.config.mts`.
- **API:** новые `POST /access-sessions/ping` (внутренний для nginx) и `GET /projects/{project_name}/access-sessions`; изменение семантики `DELETE /project-accesses/{access_id}`.
- **Документация:** `docs/instructions/{presentations-nginx,deploy,backend,frontend,smoke}.md`, `.agents/skills/frontend/SKILL.md` (правило E2E), `docs/CHANGELOG.md`.
- Не затрагиваются: оба `Makefile`, секция `environment:` в `.docker-compose/docker-compose.backend.yml`, сами презентации в `PROJECTS_PATH`, репозиторий `PresentationMaster`.
