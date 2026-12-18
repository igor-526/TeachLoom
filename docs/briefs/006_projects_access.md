# Бриф: 006_projects_access

## Общий контекст — владелец router
- Задача: `docs/tasks/006_projects_access.md`; change: `006-projects-access`.
- Цель: система постоянного доступа преподавателя к проектам (презентациям) и контролируемого доступа учеников по временным/бессрочным ссылкам, с проверкой через `nginx auth_request` (второй URL).
- Явная точка остановки от пользователя: сформировать только спецификации OpenSpec и остановиться на обсуждении открытых вопросов (без перехода к реализации, параллельно работает другой агент).
- Исходная база (2026-12-18):
  - `HEAD`: `8a0c22877dcf9208967a45884e6c0b7aa81e86cd` (`Add main navigation and projects UI (004-frontend)`).
  - `git status --porcelain=v1`: ` M .gitignore`, ` M README.md`, ` M docs/CHANGELOG.md`; untracked: `docs/briefs/003_ifnrastructure_and_projects_cicd.md`, `docs/briefs/005_teacher_access_system.md`, `docs/tasks/003_ifnrastructure_and_projects_cicd.md`, `docs/tasks/005_teacher_access_system.md`, `docs/tasks/006_projects_access.md`, `openspec/changes/003-infrastructure-and-projects-cicd/`, `openspec/changes/005-teacher-access-system/`.
  - Контрольные суммы защищённых файлов (sha256, без содержимого `.env`):
    - `Makefile`: `8d63e195d8ab7e66c8813d07cb7bccd6e87ccbbf7db83b2a56314a950da463dd`
    - `services/backend/Makefile`: `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`
    - `.gitignore`: `ed194fd0eb333339e1a970d515e587c99e720f343d9e11e31027c86789cf8ee5`
    - `README.md`: `de74d61719ed4e2ec5d08b91a7c401410e33d78293c4dabed579e2894c5d8350`
    - `docs/CHANGELOG.md`: `f05cf0fd3c3c9d4fdb30e90c59e91925be43fa6e13349cd1100a8d7aed33b3d5`
    - `services/backend/.env`: `3d4a9ad62df46b2194fca509893a58187d339ae0b682fc61cf323e331e8e34ae`
- Запреты: не трогать чужой `dirty diff`, `003_*`, `005_*`, оба `Makefile`, `.docker-compose/docker-compose.backend.yml`, продуктовый код и тесты; не запускать общие тесты/форматирование; не делать коммиты/архивацию/релиз.
- Статус: `RELEASED` (`0.1.0`, 2026-12-18; change синхронизирован, архивирован в `openspec/changes/archive/2026-12-18-006-projects-access/` и закоммичен в `239ed98`).

## Правила совместного заполнения
- Общий файл совпадает именем с задачей.
- Каждая роль дополняет только свою секцию узким patch, старые проходы не стираются.
- Отдельно отмечаются сделанное, план, наблюдения, команды и exit code.

## Router
### Проход 1 — 2026-12-18
- Маршрут на этом шаге: `router → planner → STOP (user review / open questions)` по прямому запросу пользователя.
- Выделенный write scope: `openspec/changes/006-projects-access/**` и `docs/briefs/006_projects_access.md` (не пересекается с `003_*`, `005_*` и кодом).
- Планирование завершено, `openspec validate 006-projects-access --strict` пройдён (`exit 0`). Реализация backend не запускалась (ожидание `005-teacher-access-system` и ответа пользователя по открытым вопросам).

### Проход 2 — 2026-12-18
- По ответам пользователя на 6 открытых вопросов и явному указанию оставаться на этапе планирования выполнен повторный проход `planner` (`STOP: user review / 3 уточнения`).
- Write scope прежний: `openspec/changes/006-projects-access/**` и `docs/briefs/006_projects_access.md`. Продуктовый код, тесты, compose, `Makefile` и файлы `005-teacher-access-system` не изменялись.
- `openspec status --change "006-projects-access"` (`exit 0`, `4/4 artifacts complete`) и `openspec validate 006-projects-access --strict` (`exit 0`, `Change '006-projects-access' is valid`) пройдены. Реализация не запускалась.
- Наблюдение по зависимости: по `docs/briefs/005_teacher_access_system.md` параллельный агент ещё работает над `005-teacher-access-system` (статус: `backend`, Проход 3, Этап B: frontend — исправление дефекта `D-1`).

### Проход 3 — 2026-12-18
- По ответам пользователя на 3 уточнения из Прохода 2 и явному указанию оставаться на этапе планирования выполнен `Проход 3` `planner` (`STOP: user review / 1 открытый вопрос`).
- Write scope прежний: `openspec/changes/006-projects-access/**` и `docs/briefs/006_projects_access.md`. Продуктовый код, тесты, compose, `Makefile` и файлы `005-teacher-access-system` не изменялись.
- `openspec status --change "006-projects-access"` (`exit 0`, `4/4 artifacts complete`) и `openspec validate 006-projects-access --strict` (`exit 0`, `Change '006-projects-access' is valid`) пройдены. Реализация не запускалась.
- Наблюдение по зависимости: по `docs/briefs/005_teacher_access_system.md` (строки 471, 525) задача `005-teacher-access-system` получила итоговый вердикт `PASS` от `quality_gate` (Проход 2). Технический блокер по `005` снят, но старт `006` отложен до ответа пользователя на последний открытый вопрос и прямой команды на реализацию.

### Проход 4 — 2026-12-18
- Пользователь утвердил вариант 1 по `tl_teacher_session` (stateless JWT на 7 дней без записи в БД) и дал прямую команду на старт реализации.
- Актуальный baseline перед стартом реализации:
  - `HEAD`: `0b6a41604e878d6ba187d02ca7ac1f3be3c8a0bd` (`Add teacher password access system (005-teacher-access-system)`).
  - Чужой `dirty diff` / untracked (не трогать): `.gitignore`, `README.md`, `docs/briefs/001_init.md`, `openspec/changes/001-init/*` (deleted), `docs/{briefs,tasks}/003_*`, `openspec/changes/archive/2026-12-18-00{1,3}-*`, `openspec/specs/*`. В `docs/CHANGELOG.md` добавлять только в верхнюю секцию «Не выпущено».
  - Контрольные суммы защищённых файлов (sha256):
    - `Makefile`: `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`
    - `services/backend/Makefile`: `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`
    - `.gitignore`: `ed194fd0eb333339e1a970d515e587c99e720f343d9e11e31027c86789cf8ee5`
    - `README.md`: `de74d61719ed4e2ec5d08b91a7c401410e33d78293c4dabed579e2894c5d8350`
    - `docs/CHANGELOG.md`: `9b6008bec24cf14a0d5fbe193924b8f13dd2c13ea4fb966f1170a0f577dca7c4`
    - `services/backend/.env`: `ef7736c0449a3ec599f0a268578d48917349816f484d96fec8ef7d8e7bd72519`
- Передача в `backend` с write scope: `services/backend/**`, `services/frontend/**`, `.docker-compose/docker-compose.infra.yml`, `.docker-compose/.env.example`, `.docker-compose/nginx/**`, `docs/instructions/{presentations-nginx,backend,frontend}.md`, `docs/CHANGELOG.md` (только «Не выпущено»), `openspec/changes/006-projects-access/tasks.md` (отметка выполненных задач), `docs/briefs/006_projects_access.md`. Запрещено менять оба `Makefile`, `.docker-compose/docker-compose.backend.yml`, `.docker-compose/docker-compose.frontend.yml`, `services/frontend/Dockerfile`, `services/backend/.env` и чужие файлы; не делать коммиты/архивацию/релиз.

### Проход 5 — 2026-12-18 (завершение: sync, archive, commit)
- **Основание:** прямая команда пользователя «Синхронизируй, архивируй, коммить» (и далее «выпускать версию 0.1.0 ... Потом коммить всё. В результате работы должно остаться чистое рабочее дерево»).
- **Отступление от `completion` skill:** отдельный проход независимого `quality_gate` (`## Quality_gate`) не выполнялся — завершение запущено по прямой команде пользователя после правки замечания и проверок `Backend` Прохода 1–2 (`make format && make lint && make test` — `169 passed`, coverage `99.63%`, `basedpyright: 0`, frontend `lint`/`typecheck`/`test`/`build` — `96/96`, `nginx -t`, миграции, smoke).
- **Синхронизация main specs (`openspec-sync-specs`, `Using change: 006-projects-access`):**
  - Входные данные: `openspec list --json` (`exit 0`, `root: /srv/TeachLoom`, `17/17`, `complete`), `openspec status --change "006-projects-access" --json` (`exit 0`, `isComplete: true`, 4/4 `done`), `openspec instructions archive --change "006-projects-access" --json` (`exit 0`, без `lifecycle`), `openspec instructions specs --change "006-projects-access" --json` (`exit 0`, без `rules`).
  - Созданы 3 новые main specs (`# <capability> Specification`, `## Purpose` дословно, `## Requirements`):
    - `openspec/specs/presentations-nginx/spec.md` (4 требования);
    - `openspec/specs/project-access-backend/spec.md` (7 требований);
    - `openspec/specs/project-access-frontend/spec.md` (5 требований).
  - Обновлены 2 существующие main specs (полная замена изменённых блоков требований без потери сценариев):
    - `openspec/specs/projects-read/spec.md` (`Состав карточек и фильтрация полей`: добавлено `presentation_url` и сценарий его вычисления);
    - `openspec/specs/projects-ui/spec.md` (`Колонки таблицы проектов и действия-заглушки`: оживлены ссылка и кнопки «Доступы» / «Поделиться»).
  - `diff -u` и `git diff openspec/specs/` подтвердили отсутствие delta-заголовков (`ADDED/MODIFIED/REMOVED/RENAMED Requirements`).
  - `openspec validate --specs` (`exit 0`) и `openspec validate --specs --strict` (`exit 0`) → `Totals: 15 passed, 0 failed (15 items)`.
- **Архивирование (`openspec-archive-change`):**
  - Проверено отсутствие `openspec/changes/archive/2026-12-18-006-projects-access`.
  - Выполнен `mv openspec/changes/006-projects-access openspec/changes/archive/2026-12-18-006-projects-access` (`exit 0`, `.openspec.yaml` сохранён).
  - `openspec list --json` (`exit 0`) → `changes: []`; `openspec list --specs` (`exit 0`) → 15 спецификаций.
- **Защищённые файлы:** контрольные суммы `Makefile`, `services/backend/Makefile` и `services/backend/.env` совпадают с baseline Прохода 4.

### Проход 6 — 2026-12-18 (выпуск `0.1.0`)
- **Основание:** прямая команда пользователя на выпуск версии `0.1.0` с единой версией для корня, backend и frontend, кратким `docs/CHANGELOG.md` (пилотный выпуск и список возможностей) и чистым рабочим деревом.
- **Коммиты перед релизом:**
  - `006-projects-access`: `239ed9808256651a687e91caf04d476a14d41e3a` (`Add project access control system (006-projects-access)`).
  - `001-init` / `003-infrastructure-and-projects-cicd`: `fbafe5be1ce2be0ae96075bd81d74329333a1528` (`Sync and archive 001-init and 003-infrastructure-and-projects-cicd`).
- **Сверка версий (`0.1.0`):**
  - `services/backend/pyproject.toml` → `0.1.0` (уже совпадало).
  - `services/backend/uv.lock` (`teachloom-backend`) → `0.1.0` (уже совпадало).
  - `services/backend/src/main.py` → `app.version = "0.1.0"`, `openapi()["info"]["version"] = "0.1.0"` (уже совпадало).
  - `services/frontend/package.json` → `0.1.0` (уже совпадало).
  - `services/frontend/package-lock.json` (корень и `packages[""]`) → `0.1.0` (уже совпадало).
  - Корневой репозиторий не содержит package-файла (`package.json`/`pyproject.toml`/`VERSION`); по `versioning/SKILL.md` фиктивный файл не создавался, версия корня фиксируется через `docs/CHANGELOG.md` и git-тег `0.1.0`. Теги образов `:latest` в `.docker-compose/*.yml` не изменялись.
- **Changelog:** `docs/CHANGELOG.md` обновлён — сверху оставлена пустая секция `## Не выпущено`, добавлена `## 0.1.0 — 2026-12-18` с кратким описанием пилотного выпуска и возможностей.
- **Тег и push:** на release commit `Release 0.1.0` ставится тег `0.1.0` (формат `x.x.x` по `versioning/SKILL.md`); `git push` не выполняется (не запрашивался).

## Planner
### Проход 1 — 2026-12-18
- **Прочитанная база и артефакты:**
  - `docs/tasks/006_projects_access.md` (постановка задачи).
  - `openspec/specs/projects-read/spec.md`, `openspec/specs/projects-ui/spec.md`.
  - `openspec/changes/005-teacher-access-system/{proposal,design,specs/*}` и `docs/briefs/005_teacher_access_system.md` (статус `in-progress`, 0/15 задач — в коде ещё не реализован).
  - `openspec/changes/003-infrastructure-and-projects-cicd/design.md`.
  - Backend: `settings.py`, `main.py`, `utils/{basemodel,database}.py`, `core/entities/base.py`, `core/exceptions/base.py`, `core/protocols/{repositories/base_repository_protocol,utils/project_reader_protocol}.py`, `core/schemas/{baseschema,api/projects}.py`, `core/services/projects_service.py`, `repositories/abstract_repository.py`, `depends/{services,repositories,utils}.py`, `api/projects.py`, `models/__init__.py`, `migration/{env.py,versions/20261217_0001_initial.py}`, `tests/unit/test_model_descriptions.py`, `.env.example`.
  - Frontend: `lib/{config,notifications}.ts`, `api/{client,errors}.ts`, `features/projects/ui/{ProjectsTable,ProjectsScreen,ProjectDetailDrawer}.tsx`, `ui/IconButton.tsx`, `package.json`, `Dockerfile`.
  - Compose/Makefile: `.docker-compose/docker-compose.{backend,frontend,infra}.yml`, `Makefile`.
  - Фактическая структура `/srv/PresentationMaster/output/`: 5 каталогов, у каждого `index.html`, `css/`, `js/`, `assets/` (до 130+ файлов) и `meta.json` (167 КБ, содержит `sources`); все `index.html` используют относительные пути (`css/...`, `js/...`); в корне есть общий `index.html`.
- **Ключевые решения:**
  - *Доступ ученика для вложенных ассетов:* ссылка `<base>/<encoded_project_name>/?token=<token>`; `GET /project-accesses/verify` при валидном `?token=` выставляет host-only cookie `tl_project_access` с `Path=/<encoded_project_name>/`, `HttpOnly`, `SameSite=Lax`, `Secure=_is_secure_cookie()`, чтобы одновременно открытые разные проекты не конфликтовали и все вложенные `css/`/`js/`/`assets/` загружались без `?token=`.
  - *Доступ преподавателя при 2 URL:* базовая модель — поддомены одного домена с опциональной `AUTH_COOKIE_DOMAIN` в `AuthSettings` (для `access_token` и `refresh_token`). Ссылка в таблице — `<base>/<encoded_project_name>/` без токена. В `resolve_teacher_access` (`depends/auth.py`, только для `verify`) добавлена ротация по `refresh_token` при истёкшем `access_token` (15 мин), чтобы не обрывать урок на статике.
  - *Проброс нескольких `Set-Cookie` в nginx:* так как `$upstream_http_set_cookie` в `nginx` захватывает только первый заголовок, `verify` дублирует cookie-строки в `X-Set-Access-Cookie`, `X-Set-Refresh-Cookie`, `X-Set-Project-Access-Cookie` для маппинга через `auth_request_set` + `add_header Set-Cookie ... always;`.
  - *Хранение токена:* `secrets.token_urlsafe(32)` хранится в колонке `token` (`String(128)`, `unique=True`, `index=True`) без одностороннего хеширования, т.к. преподавателю нужна кнопка повторного копирования ссылки в Drawer «Доступы».
  - *Слои и `quality_gate.md`:* `ProjectAccessService` зависит только от `ProjectAccessRepositoryProtocol` и `ProjectsReaderProtocol` (не от `AuthService`); `resolve_teacher_access` подключён только к `verify`; удаление по UUID (`DELETE /project-accesses/{access_id}`); без `PUT`/`PATCH`, без `422` в OpenAPI, без `Text` и `CheckConstraint`, без `environment:` в `docker-compose.backend.yml`; внутренние проекции `ProjectAccessCookieGrant` и `TeacherAccessState` в `core/schemas/projections/`; `verify` возвращает только `200` и `401`.
  - *Защита служебных файлов:* `nginx` и `verify` блокируют `/`, `/index.html`, `meta.json`, скрытые файлы (`.*`) и `.`/`..`; `nginx` делает редирект `/<project>` → `/<project>/$is_args$args`.
  - *Frontend:* `NEXT_PUBLIC_PRESENTATIONS_BASE_URL` (`getPresentationsBaseUrl`), `ShareProjectModal` (2 шага, 7 ярлыков: `2`, `24`, `48`, `168`, `336`, `720`, пусто), `ProjectAccessesDrawer` (справа, `50%`, 4 колонки, 2 кнопки действий, подтверждение удаления через `App.useApp().modal.confirm`), оживление `ProjectsTable` и `ProjectsScreen`.
- **Созданные артефакты (строго в write scope):**
  - `openspec/changes/006-projects-access/.openspec.yaml`
  - `openspec/changes/006-projects-access/proposal.md`
  - `openspec/changes/006-projects-access/design.md`
  - `openspec/changes/006-projects-access/tasks.md`
  - `openspec/changes/006-projects-access/specs/project-access-backend/spec.md`
  - `openspec/changes/006-projects-access/specs/project-access-frontend/spec.md`
  - `openspec/changes/006-projects-access/specs/presentations-nginx/spec.md`
  - `openspec/changes/006-projects-access/specs/projects-ui/spec.md`
- **Проверки OpenSpec:**
  - `openspec list --json` → exit `0` (`root.path = /srv/TeachLoom`).
  - `openspec new change "006-projects-access"` → exit `0`.
  - `openspec list --specs` → exit `0` (`frontend-navigation`, `infra-docs`, `projects-cicd`, `projects-read`, `projects-ui`, `table-view-layout`).
  - `openspec status --change "006-projects-access"` → exit `0` (`4/4 artifacts complete`).
  - `openspec validate 006-projects-access --strict` → exit `0` (`Change '006-projects-access' is valid`).
- **Открытые вопросы (подробно в `design.md`):**
  1. Соотношение двух URL: поддомены одного домена (`AUTH_COOKIE_DOMAIN`) или совершенно разные домены (тогда нужен exchange-тикет).
  2. Истёкшие ссылки в Drawer «Доступы»: показывать с тегом «Истёк» (и отключать ли копирование) или скрывать.
  3. Объём работ по `nginx`: только шаблон + инструкция, или также локальный `docker-compose.presentations.yml`.
  4. Где задавать URL презентаций: `NEXT_PUBLIC_PRESENTATIONS_BASE_URL` (frontend) или `PRESENTATIONS_BASE_URL` (backend).
  5. Ярлык «месяц»: `720` часов (30 суток) или иначе.
  6. Страница отказа `401`: стандартный ответ `nginx` с примером `error_page 401` или отдельный экран.
- **Критерии проверки для будущей реализации (строго после `005-teacher-access-system`):**
  - Backend: `make format`, `make lint`, `make test` (coverage `>=90%` всего `src`), `cd services/backend && uv run basedpyright`, `make be-migrate` (и откат), `test_model_descriptions.py`, отсутствие `422` и проекций в OpenAPI.
  - Frontend: `cd services/frontend && npm run lint && npm run typecheck && npm test && npm run build`, пересборка `make fe-build && make fe`, проверка `port frontend-service 3400`.
  - Smoke: проверка CRUD доступов и `GET /project-accesses/verify` (преподаватель, ротация `refresh_token`, ученик `?token=` → cookie `tl_project_access`, отказ `401` на чужом/истёкшем/удалённом токене и `meta.json`).
  - Общие проверки не запускались на этапе планирования (работает другой агент, код не менялся).

### Проход 2 — 2026-12-18
- **Сделанное (обновление спек по ответам пользователя):**
  1. *Вход преподавателя без `AUTH_COOKIE_DOMAIN`:* переход на одноразовый короткоживущий тикет (`teacher_entry_tickets`, SHA-256 хеш, `TEACHER_TICKET_TTL_SECONDS`, по умолчанию `60` с), `POST /projects/{project_name}/teacher-entry` → `GET /teacher-entry/exchange` → атомарное погашение (`used_at`), host-only cookie `tl_teacher_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, TTL `7` дней) и `302` на чистый `/<encoded_project_name>/`. Убраны `AUTH_COOKIE_DOMAIN`, ротация `access_token` в `verify` и кастомные заголовки `X-Set-*`.
  2. *Истёкшие доступы учеников:* остаются в `project_accesses` для истории (без автоудаления), но `GET /projects/{project_name}/accesses` возвращает только активные (`expires_at IS NULL OR expires_at > now()`); в Drawer «Доступы» истёкшие скрыты, тег «Истёк» убран.
  3. *`nginx` в `infra` compose:* сервис `presentations-nginx` (`nginx:1.27-alpine`, `EXPOSE_PRESENTATIONS_PORT:-8480`, read-only `PROJECTS_PATH`) в `.docker-compose/docker-compose.infra.yml`; в `.docker-compose/nginx/presentations.conf` заложен `resolver 127.0.0.11` + переменная upstream для старта до `make be`.
  4. *URL на backend:* `ProjectAccessSettings` (`PRESENTATIONS_BASE_URL`, по умолчанию `http://127.0.0.1:8480`); `ProjectCard.presentation_url` (добавлена дельта `specs/projects-read/spec.md`) и `ProjectAccessResponse.url` без сырого `token`. На frontend убрана `NEXT_PUBLIC_PRESENTATIONS_BASE_URL`.
  5. *Ярлык «месяц»:* оставлен `720` часов (30 суток).
  6. *Страница отказа `401`:* автономный статический `.docker-compose/nginx/401.html` на русском языке с просьбой перезапросить доступ у преподавателя (отдаётся напрямую со статусом `401` и `Cache-Control: no-store`).
  7. *Устранение замечаний strict-валидации:* сокращены 3 формулировки требований (`>500` символов) в `specs/project-access-backend/spec.md` (`Хранение ссылок доступа и тикетов в базе данных` → 429, `Просмотр активных и создание доступов проекта` → 471, `Доменно-независимый вход преподавателя через одноразовый тикет` → 446) без потери контракта; точный шаблон URL обмена тикета перенесён в сценарий `Успешный обмен одноразового тикета`.
- **Обновлённые/добавленные артефакты:** `proposal.md`, `design.md`, `tasks.md`, `specs/project-access-backend/spec.md`, `specs/project-access-frontend/spec.md`, `specs/presentations-nginx/spec.md`, `specs/projects-ui/spec.md`, `specs/projects-read/spec.md` (новая дельта).
- **Команды и exit code:**
  - `openspec validate 006-projects-access --strict` (до правки) → exit `1` (3 warning `>500` символов в `specs/project-access-backend/spec.md`).
  - `openspec status --change "006-projects-access"` → exit `0` (`4/4 artifacts complete`).
  - `openspec validate 006-projects-access --strict` (после правки) → exit `0` (`Change '006-projects-access' is valid`).
- **Оставшиеся уточнения перед финализацией плана (не блокируют структуру, подробнее в `design.md`):**
  1. Уточнение по доменам/путям (не планируется ли префикс пути на том же origin, например `domain.ru/slides/`).
  2. TTL `tl_teacher_session` и отзыв при logout (stateless JWT на 7 дней vs более короткий TTL / отзыв через БД).
  3. Место страницы `401` (автономный HTML в `presentations-nginx` vs страница внутри Next.js).
- **План:** дождаться ответов пользователя на 3 уточнения и `PASS` `quality_gate` по `005-teacher-access-system`; только после команды пользователя переходить к реализации. Общие тесты/форматирование не запускались.

### Проход 3 — 2026-12-18
- **Сделанное (уточнение спек по ответам пользователя):**
  1. *Домены (согласовано):* зафиксировано, что в production TeachLoom и презентации будут на разных поддоменах одного корневого домена без префикса пути (например, `app.domain.ru` и `slides.domain.ru`). Схема с одноразовым exchange-тикетом и host-only cookie сохранена (без `AUTH_COOKIE_DOMAIN`).
  2. *Страница отказа `.docker-compose/nginx/401.html` (согласовано и детализировано):* подтверждена отдача автономной статики от `presentations-nginx` с HTTP `401` и `Cache-Control: no-store`. В `specs/presentations-nginx/spec.md`, `design.md`, `tasks.md` и `proposal.md` закреплено, что текст страницы пишется на понятном русском языке для учеников **без технического жаргона** (`401`, `Unauthorized`, `nginx`, `cookie`, `token`/`токен`): заголовок «Нет доступа к презентации», краткое объяснение возможных причин (срок действия ссылки истёк, доступ закрыт преподавателем или ссылка скопирована не полностью), призыв обратиться к преподавателю за новой ссылкой, адаптивная карточка без внешних ресурсов и без URL TeachLoom.
  3. *Открытый вопрос `tl_teacher_session` (остаётся открытым):* пользователь попросил пояснить смысл stateless JWT на 7 дней и поведения при выходе. В `design.md` (`## Open Questions`) оставлен один этот вопрос, переписанный простым языком с 3 вариантами (7 дней без БД по умолчанию, более короткий TTL, мгновенный отзыв через БД).
- **Обновлённые артефакты:** `specs/presentations-nginx/spec.md` (длина требования `Отдельная страница отказа в доступе (401)` — `421` символ), `design.md`, `tasks.md`, `proposal.md`.
- **Команды и exit code:**
  - `openspec status --change "006-projects-access"` → exit `0` (`4/4 artifacts complete`).
  - `openspec validate 006-projects-access --strict` → exit `0` (`Change '006-projects-access' is valid`).
- **План:** пояснить пользователю смысл варианта с `tl_teacher_session`, дождаться выбора и явной команды на переход к реализации (зависимость `005-teacher-access-system` уже имеет `PASS` `quality_gate`). Общие тесты/форматирование не запускались.

### Проход 4 — 2026-12-18
- Закрыт последний открытый вопрос в `openspec/changes/006-projects-access/design.md` (принят вариант 1: stateless JWT `tl_teacher_session` на 7 дней без записи в БД) и обновлено поле `Mitigation` в секции `Risks / Trade-offs`.
- Статус: `READY_FOR_BACKEND`.

## Backend
### Проход 1 — 2026-12-18
- **Сделанное (этапы 1–4 `tasks.md` выполнены целиком):**
  - **Backend (этапы 1–2):**
    - `services/backend/src/settings.py` (`ProjectAccessSettings`: `PRESENTATIONS_BASE_URL`, `TEACHER_TICKET_TTL_SECONDS`), `services/backend/.env.example`.
    - Модели `project_accesses`, `teacher_entry_tickets` (`String(length)`, без `Text` и `CheckConstraint`), миграция `services/backend/src/migration/versions/20261218_0002_project_accesses.py` (`down_revision = "20261217_0001"`).
    - Сущности `ProjectAccess`, `TeacherEntryTicket`; протоколы и репозитории `ProjectAccessRepository`, `TeacherEntryTicketRepository`; DI через `Depends(get_session)`.
    - Расширение `auth`: `create_presentations_token` (`token_type="presentations_teacher"`, TTL `refresh_token_ttl`), `issue_presentations_token` / `verify_presentations_token`, `resolve_teacher_presentations_access`, публичный `is_secure_cookie`.
    - Расширение `projects`: каноническое `presentation_url` в `ProjectCard`, вычисление и перезапись в `ProjectsService`.
    - Схемы `core/schemas/api/{project_accesses,teacher_entry}.py` и внутренняя проекция `core/schemas/projections/project_accesses.py` (`ProjectAccessCookieGrant`, не экспонируется в OpenAPI); сервисы `ProjectAccessService`, `TeacherEntryService`; роутеры `api/project_accesses.py` (`GET /project-accesses/verify` до `DELETE /project-accesses/{access_id}`) и `api/teacher_entry.py` (`POST /projects/{project_name}/teacher-entry`, `GET /teacher-entry/exchange` → `302` + host-only `tl_teacher_session`), `Cache-Control: no-store`.
    - Тесты: обновлены `tests/unit/test_security.py`, `tests/unit/test_auth_service.py`, `tests/api/test_projects.py`, `tests/api/test_errors.py`; добавлены `tests/unit/test_project_access_settings.py`, `tests/unit/test_project_access_repositories.py`, `tests/unit/test_project_access_service.py`, `tests/unit/test_teacher_entry_service.py`, `tests/api/test_project_accesses.py`, `tests/api/test_teacher_entry.py`.
    - Исправлен `E501` в `src/core/schemas/api/project_accesses.py` (перенос `description`), в unit-тестах сервисов импорты приведены к `from core.services import ...`.
  - **Frontend (этап 3):**
    - `src/types/api/projects.ts` (`presentation_url`), `src/types/api/projectAccess.ts` (только `export type`).
    - `src/features/projects/services/projects.ts` (`presentation_url` в `ProjectCardSchema`, экспорт `parseOrThrow`), `src/features/projects/services/projectAccess.ts` (`listProjectAccesses`, `createProjectAccess`, `deleteProjectAccess`, `createTeacherEntry` через `apiFetch` с Zod `satisfies z.ZodType<Dto>`, `copyTextToClipboard` с fallback через `textarea`).
    - `src/features/projects/hooks/useProjectAccesses.ts` (защита от устаревших ответов, `createAccess`, `deleteAccess`, `reload`).
    - `src/features/projects/ui/ShareProjectModal.tsx` (2 шага, 7 ярлыков длительности `2/24/48/168/336/720/null`, сброс состояния при повторном открытии через `sessionKey`, `readOnly` поле и копирование).
    - `src/features/projects/ui/ProjectAccessesDrawer.tsx` (справа 50%, 4 колонки, «—», «Бессрочно», копирование, удаление с `App.useApp().modal.confirm`).
    - Обновлены `ProjectDetailDrawer.tsx` (`presentation_url` в `KNOWN_PROJECT_KEYS`), `ProjectsTable.tsx` (чистый `href`, `target="_blank"`, `rel="noopener noreferrer"`, перехват только обычного левого клика), `ProjectsScreen.tsx` (синхронный `window.open("about:blank", "_blank")`, закрытие вкладки при ошибке, предупреждение при блокировке popup, взаимоисключающие Drawer-ы).
    - Тесты: обновлены `projects.test.ts`, `projectsHooks.test.ts`, `ProjectsScreen.test.tsx`, `e2e/smoke.spec.ts`; добавлены `projectAccess.test.ts`, `useProjectAccesses.test.ts`, `ShareProjectModal.test.tsx`, `ProjectAccessesDrawer.test.tsx`.
  - **Инфраструктура и документация (этап 4):**
    - `.docker-compose/nginx/presentations.conf` (динамический `resolver 127.0.0.11`, блокировка `/`, `/index.html`, `meta.json`, dotfiles, редирект `^/([^/]+)$`, `/_auth/verify`, `/_auth/teacher`, `auth_request`, `Cache-Control: private, no-store`).
    - `.docker-compose/nginx/401.html` (автономная адаптивная страница отказа на русском языке без технического жаргона и без URL TeachLoom).
    - `.docker-compose/docker-compose.infra.yml` (добавлен `presentations-nginx` `nginx:1.27-alpine`, `EXPOSE_PRESENTATIONS_PORT:-8480`, read-only bind mount `PROJECTS_PATH` с `create_host_path: false`), `.docker-compose/.env.example`.
    - `docs/instructions/presentations-nginx.md`, обновления `docs/instructions/{backend,frontend}.md` и `docs/CHANGELOG.md` (только секция «Не выпущено»).
- **Наблюдения:**
  - При первом запуске `make be-migrate` межконтейнерный трафик (ICC) в старой сети `teachloom_network` (созданной 2026-12-17) падал по таймауту (устаревшие правила `iptables` на мосту; на свежей bridge-сети ICC работал). Пересоздание `teachloom_network` (`docker stop ... && docker network rm/create teachloom_network`) с сохранением volume `teachloom_db_data` полностью устранило проблему; `make infra` (до `backend-service`), `make be-migrate`, `make be` и `make fe` прошли успешно.
  - Проверены sha256 защищённых файлов (`Makefile`, `services/backend/Makefile`, `.gitignore`, `README.md`, `services/backend/.env`) — совпадают с baseline; `.docker-compose/docker-compose.{backend,frontend}.yml` и `services/frontend/Dockerfile` не изменялись.
  - Инварианты слоёв (`from core.services`, `from models`, `from core.protocols.utils`, отсутствие `Text`/`CheckConstraint`, отсутствие `NEXT_PUBLIC_PRESENTATIONS_*`) проверены.
- **Команды и exit code:**
  - `make format && make lint && make test && (cd services/backend && uv run basedpyright)` → exit `0` (`169 passed`, coverage `99.63%`, `basedpyright: 0 errors, 0 warnings, 0 notes`).
  - После правки импортов в 2 unit-тестах сервисов: `uv run pytest tests/unit/test_project_access_service.py tests/unit/test_teacher_entry_service.py --no-cov && uv run ruff check ...` → exit `0` (`39 passed`), `make lint` → exit `0`.
  - `cd services/frontend && npm run lint && npm run typecheck && npm test && npm run build` → exit `0` (`eslint: 0 errors, 0 warnings`, `tsc --noEmit: 0`, `vitest: 20/20 files, 96/96 tests passed`, `next build: exit 0`).
  - `docker compose -f .docker-compose/docker-compose.infra.yml --env-file .docker-compose/.env.example config` → exit `0`.
  - `make infra` (при остановленном `teachloom-backend-service`) + `docker exec teachloom-presentations-nginx nginx -t` → exit `0`.
  - `alembic upgrade head` → `alembic downgrade 20261217_0001` → `alembic upgrade head` (на живой `teachloom-db`) → exit `0`; `make be-migrate` → exit `0`.
  - `make be-build && make be` → exit `0` (`teachloom-backend-service` `Up (healthy)` на `:8400`).
  - `make fe-build && make fe` → exit `0`, `docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400` → `0.0.0.0:3400` (exit `0`), `GET http://127.0.0.1:3400/` → `200`.
  - `openspec validate 006-projects-access --strict` → exit `0`.
  - Сквозная smoke-проверка против живых `:8400` и `:8480` (без вывода секретов, с очисткой тестовых строк БД) → exit `0` (`GET /projects` с `presentation_url`, чистая ссылка без cookie → `401` HTML, `/`, `/index.html`, `meta.json`, dotfile → `404`, `teacher-entry` → `exchange` `302` + host-only `tl_teacher_session`, повтор тикета → `401` HTML, проект и ассет преподавателем → `200`, `POST`/`GET` доступов с скрытием истёкшего при сохранении в БД, вход ученика по `?token=` → `200` + `tl_project_access` → ассет `200`, чужой проект и истёкший токен → `401` HTML, `DELETE` → отзыв `401` HTML).
- **Статус передачи:** готово к независимому `quality_gate` (Playwright E2E с живым паролем при необходимости запускается отдельно). Коммиты, архивация и релиз не выполнялись.

### Проход 2 — 2026-12-18
- **Правка по замечанию пользователя (убрана обёртка `resolve_teacher_presentations_access`):**
  - Удалена `resolve_teacher_presentations_access` из `services/backend/src/depends/auth.py` (файл возвращён к состоянию `HEAD` / `005-teacher-access-system`, где осталась только `require_teacher_access`).
  - В `services/backend/src/api/project_accesses.py` (`GET /project-accesses/verify`) добавлена прямая инъекция `auth_service: Annotated[AuthService, Depends(get_auth_service)]` и cookie `tl_teacher_session: Annotated[str | None, Cookie()] = None` с вызовом `auth_service.verify_presentations_token(tl_teacher_session)` (симметрично `GET /teacher-entry/exchange` в `api/teacher_entry.py`; `ProjectAccessService` не получил зависимость от `AuthService`).
  - Удалены импорт и 2 вызова `resolve_teacher_presentations_access` из `services/backend/tests/unit/test_auth_service.py` (проверки `AuthService.verify_presentations_token` сохранены).
  - Синхронизированы `openspec/changes/006-projects-access/design.md` (таблица DI) и `openspec/changes/006-projects-access/tasks.md` (п. `2.1`).
- **Команды и exit code:**
  - `make format && make lint && make test && (cd services/backend && uv run basedpyright)` → exit `0` (`169 passed`, coverage `99.63%`, `basedpyright: 0 errors, 0 warnings, 0 notes`).
  - `openspec validate 006-projects-access --strict` → exit `0`.
  - Живой smoke `GET /project-accesses/verify` (`:8400`) и `GET /<project>/` (`:8480`) без cookie / с валидной / с невалидной `tl_teacher_session` → exit `0`.

## Quality_gate
