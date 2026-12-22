# Бриф: 013_calendar

## Общий контекст — владелец router
- Задача: `docs/tasks/013_calendar.md`; change: `013-calendar`.
- Область: расписание преподавателя — backend (воркспейсы календаря с
  сидированным неудаляемым «Основной», события недели с учеником или группой)
  и frontend (пункт меню «Расписание» между проектами и учениками, селектор
  воркспейса с редактированием/удалением, выбор недели, недельный вид пн–вс
  со скрытием дней, создание через модалку, DnD переноса и изменения границ,
  удаление по ПКМ). Выбор библиотеки должен допускать будущие виды «день» и
  «месяц» и множественный выбор событий.
- Режим пользователя (2026-12-22): «Только планируем». Проход останавливается
  после planner; передача backend, реализация и gate не выполняются без
  отдельной команды пользователя.
- Запреты: оба Makefile read-only; `docs/tasks/013_calendar.md` не изменять;
  изменения в `services/**`, README, `docs/instructions/**`, CHANGELOG не
  вносить в этом проходе; архивация, sync main specs, релиз, коммит, тег,
  новая ветка — не разрешены.
- Исходная база: HEAD `808b8bd`; `git status --porcelain=v1 -uall` до прохода —
  ` M .gitignore`, `?? docs/tasks/013_calendar.md` (чужой dirty diff, сохранять).
- Защищённые файлы (sha256): `Makefile` `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`,
  `services/backend/Makefile` `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`.
- Ответы пользователя, проход 2 (2026-12-22):
  1) сидирование — по образцу штатной системы MoneyHelper
     `\\wsl.localhost\MoneyHelper_WSL\srv\moneyhelper\backend\src\seeds`
     (чтение: `wsl.exe -d MoneyHelper_WSL -- ...`, только чтение);
  2) вопрос: умеет ли библиотека окрашивать события разными цветами — нужен
     ответ planner по фактическому API; функциональность цвета в scope не добавлена;
  3) повторы, шаблоны и т. п. — в других задачах; сейчас только разовые занятия;
  4) логику хранения скрытых дней сейчас не реализуем — глобальные настройки
     будут в другой задаче;
  5) границы оси времени — ответа нет, вопрос остаётся открытым.
  Режим прежний: «продолжай планирование без реализации».
- Ответы пользователя, проход 3 (2026-12-22):
  1) границы оси времени — согласие с рекомендацией router: ось всегда
     включает 09:00–18:00 и расширяется, если занятия показанной недели
     выходят за эти границы;
  2) скрытые дни — не трогать, исключены из задачи целиком (решится в других
     задачах);
  3) команда «Приступай к реализации» — реализация разрешена. PASS не
     разрешает архивацию, sync main specs, релиз, коммит, тег, новую ветку.
- Ответы пользователя, проход 5 (2026-12-22): убрать `UpsertRepositoryProtocol`,
  перенести общий `upsert_many` в `AbstractRepository`, оставить сидирование
  инфраструктурной утилитой вне ядра (`core`).
- Статус: PASS quality_gate (проход 3), спецификации синхронизированы, change
  `013-calendar` архивирован, изменения закоммичены в `main` без push и без
  повышения версии (`0.2.0`).

## Правила совместного заполнения
- Каждый агент дополняет только свою секцию узким patch, не переписывает файл.
- Каждый проход добавляется с датой и номером, прежние записи сохраняются.

## Router
### Проход 1 — 2026-12-22
- Маршрут: router → planner; остановка после planning по просьбе пользователя.
- Write scope planner: `openspec/changes/013-calendar/**`, секция `## Planner`
  этого brief.
- Передача: planner (подготовить валидный change и список открытых вопросов).
- Получено от planner (2026-12-22): change `013-calendar` создан,
  `openspec validate 013-calendar --strict` — exit 0 (по сообщению planner,
  router не перепроверял продукт). Четыре открытых вопроса пользователю:
  сидирование (миграция Alembic по умолчанию), разовые/повторяющиеся занятия,
  границы оси времени, хранение скрытых дней.
- Статус: остановлено после planning по режиму «Только планируем»; backend
  не запускался. Следующий шаг — ответы пользователя (при отличии от умолчаний —
  повторный проход planner) и отдельная команда на реализацию.
### Проход 2 — 2026-12-22
- Ответы пользователя записаны в общий контекст; передача planner на проход 2
  (тот же write scope, реализация запрещена).
- Первая попытка planner прервана ошибкой 429 без правок (проверено router по
  `rg`); задание передано повторно.
- Получено от planner (2026-12-22, по сообщению planner, продукт router не
  проверял): сидирование перенесено по образцу MoneyHelper (`seeds/*.json` +
  `utils/seeding.py`, запуск из `lifespan` при `SEEDING_ENABLED`, upsert по UUID,
  advisory-lock), вставка из миграции убрана; скрытые дни и повторы исключены
  из scope; цвета событий FullCalendar 7 поддерживает (`color`, `contrastColor`,
  `className`, `eventColor`, `eventClass`), в scope не добавлены;
  `openspec validate 013-calendar --strict` — exit 0.
- Открытые вопросы пользователю: границы оси времени; толкование скрытых дней
  (исключены целиком vs скрытие в UI без сохранения).
- Статус: остановлено после planning по режиму «Только планируем»; backend
  не запускался.
### Проход 3 — 2026-12-22
- Ответы пользователя записаны в общий контекст; режим сменён на реализацию.
- Маршрут: planner (правка границ оси времени) → backend → quality_gate → PASS.
- Получено от planner (проход 3): ось 09–18 с расширением по занятиям недели,
  открытых вопросов нет; `openspec validate 013-calendar --strict` — exit 0
  (перепроверено router). Write scope backend — секция `## Planner`, проход 3.
- Разделение реализации (непересекающиеся write scope, параллельно):
  - backend-API: группы tasks 1–3; `services/backend/**` из scope planner,
    `docs/instructions/backend.md`, отметки 1.x–3.x в tasks.md, подсекция
    «Проход 1 — backend-API»;
  - backend-UI: группы tasks 4–5 (кроме README/CHANGELOG и прогона e2e);
    `services/frontend/**` из scope planner, `docs/instructions/frontend.md`,
    `.agents/skills/frontend/SKILL.md`, подсекция «Проход 1 — backend-UI»;
    tasks.md не правит до итогового шага.
  - Итоговый шаг (после обоих): e2e 5.7, README, CHANGELOG «Не выпущено»,
    отметки 4.x–6.x, группа 6 — один исполнитель.
- Передано: backend-API (Faraday) и backend-UI (Leibniz) запущены параллельно.
- Получено от backend-API (по сообщению исполнителя, router не перепроверял):
  группы 1–3 готовы, кроме 3.2 (README/CHANGELOG — итоговый шаг, текст
  предложен); `make format/lint/test` (547 passed, coverage 99.38%),
  `uv run basedpyright`, smoke 3.3, `openspec validate --strict` — exit 0.
  Ожидается backend-UI.
- Получено от backend-UI (по сообщению исполнителя): 4.1–4.3, 5.1–5.5 выполнены;
  5.6/5.7 — тесты написаны, не запускались; 5.8 — без README/CHANGELOG;
  `npm run lint/typecheck/test/build` — exit 0 (317 тестов), контейнер
  пересобран, `/schedule` — 200 (порт 3400). Один нестабильный
  существующий тест «Учеников» в первом прогоне — передать gate.
- Передано: итоговый шаг backend-final (один исполнитель): e2e 5.6/5.7, README,
  CHANGELOG «Не выпущено», отметки 3.2, 4.x–6.x, группа 6.
- Получено от backend-final (по сообщению исполнителя): e2e 6/6, README и
  CHANGELOG внесены, отметки 3.2, 4.1–4.3, 5.1–5.8; backend format/lint/test
  (547, 99.38%)/basedpyright — exit 0; frontend lint/typecheck/build — 0,
  `npm test` — 1/1/0 из-за существующего нестабильного теста «удаляет ученика
  только после подтверждения» (`pointer-events: none`), падает и на HEAD.
- Решение router (разрешение scope, требования не меняются): расширить write
  scope backend-final на `services/frontend/src/features/students/ui/StudentsScreen.test.tsx`
  (только стабилизация теста, без ослабления проверок и без правок продукта);
  критерий — `npm test` exit 0 в 5 прогонах подряд, затем отметка 6.1.
- Получено от backend-final (по сообщению исполнителя): `waitTreeLoaded` ждёт снятия
  `.ant-spin-spinning`; `npm test` 5/5 exit 0, lint/typecheck/build — 0; 6.1 отмечен,
  все пункты tasks 1.1–6.1 выполнены.
- Передано quality_gate (проход 1): независимая проверка по `agents/quality_gate.md`.
- Получено от quality_gate (проход 1): **PASS**, дефектов 013 нет (по записи gate).
  Вне 013: нестабильный e2e `services/frontend/e2e/smoke.spec.ts:340`
  («отключённая защита», падал 3 из 5 и без тестов расписания) — кандидат в
  отдельную задачу; 19 мягко удалённых тестовых воркспейсов в dev-БД.
- Статус: PASS. Архивация, sync main specs, релиз, коммит, тег, ветка — не
  выполнялись, требуют отдельной команды пользователя.

### Проход 4 — 2026-12-22
- HEAD `808b8bd`, `git status --porcelain=v1 -uall` — 104 строки предыдущего прохода;
  Makefile совпадают с исходными, sha256 `.gitignore` `3a050bb3e3edd34d14a6198c84cff6bfa0d0fea3871f1b8ddf5b72542c9cd212`,
  `docs/tasks/013_calendar.md` `c4588f1dadb748ab7e2c52bb2792e95b8249581201929aef667ce92507fb77d9`.
- Запрос: создание воркспейса пунктом селекта, компактная дата с «+» сбоку,
  ПКМ → меню с удалением → подтверждение, общий выбор Г:/У:, окончание
  в поле на час позже выбранного начала с ручной корректировкой.
- Planner: change 013-calendar и своя секция; backend: UI расписания, типы UI,
  тесты расписания, инструкции frontend, README и «Не выпущено», отметки новых
  задач и своя секция; далее независимый gate. Без изменений API и релиза.

- По отчётам planner и backend: change валиден, 7.1–7.6 выполнены,
  320 unit и 2 e2e расписания прошли. Передано на независимую проверку.
- От quality_gate получен PASS прохода 2 по пяти изменениям, без замечаний.
  Архивация, коммит и выпуск не выполнялись.

### Проход 5 — 2026-12-22
- Запрос пользователя: убрать отдельный UpsertRepositoryProtocol, перенести
  upsert_many в абстрактный репозиторий. Сохранить поведение сидирования и API.
- Уточнение: сидирование оставить простой инфраструктурной утилитой вне ядра,
  без специальных протоколов в core. Включено в передачу planner.
- HEAD `808b8bd`, status -uall — 112 путей, Makefile совпадают с исходными.
  Сохранять весь dirty diff, включая 014. Planner — change 013 и ## Planner,
  backend — базовый и календарный репозитории/протоколы, сидирование, связанные
  тесты и документация, отметки новых задач и своя секция; затем независимый gate.

- По отчётам planner и backend (проход 5): change валиден, 8.1–8.4 выполнены,
  `make test` 554 passed, coverage 99,38%. Передано на независимую проверку.
- Получено от quality_gate (проход 3, 2026-12-22): **PASS**, дефектов нет.
  `UpsertRepositoryProtocol` и `SeedingLockRepositoryProtocol` удалены, общий
  `upsert_many` в `AbstractRepository`, сидирование — инфраструктурная утилита
  вне `core`. Архивация, sync main specs, коммит, тег и релиз не выполнялись.

### Проход 6 — 2026-12-22 (завершение)
- Прямая команда пользователя: «Синхронизируй, архивируй, коммить. Без пуша и
  повышения версии». Активированы skills `completion` и `versioning` (режим без
  выпуска: записи остаются в `## Не выпущено`, версия `0.2.0` не меняется, тег и
  `git push` запрещены).
- Передача planner: синхронизация delta specs `013-calendar` (`calendar-backend`,
  `calendar-ui`, `frontend-navigation`) в `openspec/specs/` по `openspec-sync-specs`
  и архивация `openspec/changes/013-calendar` в
  `openspec/changes/archive/2026-12-22-013-calendar` по `openspec-archive-change`,
  без затрагивания параллельного `014-calendar-templates`, `.gitignore` и Makefile.
- Получено от planner и проверено router: созданы main specs
  `openspec/specs/calendar-backend/spec.md` и `openspec/specs/calendar-ui/spec.md`,
  обновлён `openspec/specs/frontend-navigation/spec.md` (delta-заголовков и `TBD`
  нет); change перемещён в `openspec/changes/archive/2026-12-22-013-calendar/`
  (задачи 34/34). `openspec validate --specs --strict` → exit 0 (27/27),
  `openspec validate --all --strict` → exit 0 (28/28).
- CHANGELOG: запись `013_calendar` оставлена в `## Не выпущено`; версии пакетов
  (`0.2.0`) не повышались, тег не создавался, `git push` не выполнялся.
- В коммит не включены исходная чужая правка ` M .gitignore` (`temp/`) и файлы
  параллельной задачи `014` (`docs/tasks/014_calendar_templates.md`,
  `docs/briefs/014_calendar_templates.md`, `openspec/changes/014-calendar-templates/`).
- `git diff --cached --check` → exit 0. Коммит задачи `41ee45b` в `main`; тег и `git push` не выполнялись по условию команды.

## Planner
### Проход 1 — 2026-12-22
- **Режим:** «Только планируем» — backend не запускается без отдельной команды
  пользователя. Write scope прохода: `openspec/changes/013-calendar/**` и эта
  секция. Код, README, `docs/instructions/**`, CHANGELOG, Makefile, `openspec/specs/**`
  и `docs/tasks/013_calendar.md` не менялись; архивации, коммитов, веток и тегов нет.
- **Прочитано:** `AGENTS.md`, `.agents/skills/project-pipeline/SKILL.md`,
  `agents/planner.md`, `.agents/skills/frontend/SKILL.md`, `docs/instructions/frontend.md`,
  `docs/instructions/backend.md`, задача и brief `013_calendar`, `openspec/config.yaml`,
  generated skill `openspec-propose` (по нему создан change), образец
  `openspec/changes/archive/2026-12-21-012-listeners/**`; main specs
  `frontend-navigation`, `table-view-layout`, `database-migrations`,
  `backend-http-foundation`, `students-backend`, `students-ui`, `folders-ui` (оглавление).
  Backend: `models/*`, `utils/basemodel.py`, миграции `0001`–`0005`, `migration/env.py`,
  `core/entities/{base,student_group}.py`, `repositories/{abstract,student_group}_repository.py`,
  протоколы репозиториев, `core/services/{student,student_group,folder}_service.py`,
  `depends/{services,repositories}.py`, `api/{student_groups,project_accesses}.py`,
  `main.py`, `core/exceptions`, `core/schemas/baseschema.py`, `tests/student_fakes.py`,
  `tests/unit/test_model_descriptions.py`, `pyproject.toml`, Dockerfile и
  `.docker-compose/docker-compose.backend.yml`. Frontend: `package.json`, дерево `src`,
  `MainScreenLayout.tsx`, `main-screen-layout.css`, `TableViewLayout.tsx` и его CSS,
  `features/students/{app,services}`, `types/api/studentGroups.ts`, `AppProviders.tsx`,
  `src/test/setup.ts`.
- **Факты baseline:** HEAD `808b8bd`; голова Alembic `20261221_0005`; sha256 обоих
  Makefile совпадают с записанными router. **Системы сидирования в проекте нет**
  (только `seed_mock*.sql` в `services/backend/.gitignore`); миграции данных не
  вставляют. Фичи frontend друг друга не импортируют; `formatStudentName` — в
  `features/students/services/students.ts`. `dayjs@1.11.23` стоит только транзитивно
  (antd 6.7.4), локаль dayjs `ru` не подключена. Календарных библиотек нет.
- **Артефакты:** `openspec/changes/013-calendar/{.openspec.yaml,proposal.md,design.md,tasks.md}`,
  `specs/calendar-backend/spec.md` (новая), `specs/calendar-ui/spec.md` (новая),
  `specs/frontend-navigation/spec.md` (MODIFIED «Верхнее главное меню», «Раздел
  «Ученики»», ADDED «Раздел «Расписание»»).
- **Решения (design):**
  - D1/D5: таблицы `calendar_workspaces` (`name String(100)`, `hidden_weekdays
    ARRAY(SmallInteger)`) и `calendar_events` (`workspace_id`, `student_id` или
    `group_id`, `starts_at`/`ends_at timestamptz`), мягкое удаление и FK `RESTRICT`
    как в `012`; правила участника и интервала — в Entity без `CheckConstraint`.
  - D2: занятия разовые на дату (по умолчанию, вопрос 2).
  - D3: основной воркспейс `0c0a1e4d-2026-4c13-8013-000000000001` «Основной» —
    `op.bulk_insert` в миграции `20261222_0006`; литерал сверяется тестом с
    `MAIN_WORKSPACE_ID` сервиса (по умолчанию, вопрос 1).
  - D4: хранение UTC, вход только с поясом (наивное → `400`), неделю и день
    колонки считает frontend в поясе браузера; длительность ≤ 24 ч; интервал
    чтения ≤ 42 суток.
  - D6/D7: `CalendarWorkspaceService` — список/создание/переименование/скрытые
    дни (`get_calendar_workspace_service`: репозиторий воркспейсов) и удаление с
    каскадом (`get_calendar_workspace_delete_service`: + репозиторий занятий);
    защита основного — сравнение UUID из пути до чтения БД. `CalendarEventService` —
    список (`get_calendar_event_list_service`: занятия + воркспейсы), создание
    (`get_calendar_event_create_service`: занятия + воркспейсы + ученики + группы),
    изменение времени и удаление (`get_calendar_event_service`: только занятия).
    Маршруты: `GET/POST /calendar-workspaces`, `POST/DELETE /calendar-workspaces/{id}`,
    `POST /calendar-workspaces/{id}/hidden-weekdays`, `GET/POST
    /calendar-workspaces/{id}/events`, `POST /calendar-events/{id}/time`,
    `DELETE /calendar-events/{id}`. DTO — в модулях своих ресурсов, без вложенных
    карточек учеников/групп; обоснование каждого нового типа — design D5/D6.
  - D8: `pg_advisory_xact_lock(7_310_014_216_513_020_013)` для изменений
    воркспейсов и создания занятий; изменение времени и удаление занятия — условный
    `UPDATE … WHERE is_deleted = false RETURNING` (без «воскрешения»).
  - D9: скрытые дни — у воркспейса на backend (вопрос 4). D10: границы оси — на
    frontend по занятиям показанной недели, без занятий 09:00–18:00 (вопрос 3).
  - D11: FullCalendar 7 (`@fullcalendar/react@7.2.0`, MIT, плагины из подпутей,
    peer `temporal-polyfill`); сравнение с react-big-calendar, Schedule-X, TOAST UI,
    EventCalendar и своей сеткой — в design. Пакеты FullCalendar v6 не ставить.
  - D12: `formatStudentName` переезжает в `src/lib/studentName.ts`, чтобы фича
    `schedule` не импортировала фичу `students`.
- **Команды (exit code):** `git rev-parse --short HEAD` → `808b8bd` (0);
  `sha256sum Makefile services/backend/Makefile` (0, совпадает); `git status --short` (0);
  `openspec list --json` (0, root `/srv/TeachLoom`); `openspec instructions create --json`
  (0, lifecycle-действий нет); `openspec new change "013-calendar"` (0);
  `openspec status --change "013-calendar" --json` (0); `openspec instructions
  {proposal,specs,design,tasks} --change "013-calendar" --json` (0); `npm view`
  `@fullcalendar/{react,core,timegrid,interaction,daygrid}`, `@full-ui/headless-calendar`,
  `react-big-calendar`, `@schedule-x/{react,calendar,drag-and-drop,resize}`,
  `@toast-ui/react-calendar`, `@event-calendar/core`, `temporal-polyfill`, `dayjs` (0,
  сеть доступна); `npm pack @fullcalendar/core@7.2.0 @fullcalendar/react@7.2.0
  @full-ui/headless-calendar@7.2.0` в `/tmp/fc7` вне репозитория (0, проверены LICENSE
  MIT и опции в `.d.ts`); `openspec validate 013-calendar --strict` (0, «Change
  '013-calendar' is valid»).
- **Риски:** молодой мажор FullCalendar 7 (7.0.0 — 06.2026) и новый peer
  `temporal-polyfill`; jsdom не раскладывает FullCalendar — DnD/resize/ПКМ только в
  Playwright; ось по занятиям недели может сжаться до часа и ограничить DnD;
  встроенного множественного выбора событий нет ни в одной бесплатной библиотеке
  (строится поверх `eventClick`); ручное удаление строки основного воркспейса в БД
  API не восстанавливает.
- **Открытые вопросы пользователю (change подготовлен по умолчаниям; иной ответ —
  новый проход planner до backend):**
  1. Сидирование: системы нет. По умолчанию — данные в миграции Alembic. Иначе —
     отдельный механизм (правка read-only Makefile/compose).
  2. Занятия: по умолчанию разовые на дату. Иначе — еженедельные серии.
  3. Ось времени: по умолчанию строго по занятиям показанной недели, иначе
     09:00–18:00. Альтернативы — по всем занятиям воркспейса; объединение с 09–18.
  4. Скрытые дни: по умолчанию у каждого воркспейса на backend. Иначе — одна
     настройка в браузере (`localStorage`).
- **Handoff backend (после команды пользователя):** вход — задача, brief, change
  `013-calendar` (proposal/design/tasks/specs), инструкции и skills выше.
  Write scope: `services/backend/src/{models,migration/versions,core/entities,core/schemas/api,
  core/protocols/repositories,repositories,core/services,depends,api}/**`, `services/backend/src/main.py`,
  `services/backend/tests/**`; `services/frontend/{package.json,package-lock.json}`,
  `services/frontend/src/{app/schedule,app/MainScreenLayout.tsx,app/MainScreenLayout.test.tsx,
  features/schedule,features/students,lib,types,test}/**` (в `features/students` — только
  перенос `formatStudentName`), `services/frontend/e2e/schedule.spec.ts`; `README.md`,
  `docs/instructions/{backend,frontend}.md`, `docs/CHANGELOG.md` («Не выпущено»),
  строка стека в `.agents/skills/frontend/SKILL.md`; checkbox в
  `openspec/changes/013-calendar/tasks.md`; секция `## Backend` brief. Вне scope:
  оба Makefile, compose/Dockerfile, `openspec/specs/**`, архив, `docs/tasks/**`,
  ` M .gitignore`. Критерии: все задачи `tasks.md` с их проверками; backend
  `make format` → `make lint` → `make test` (coverage всего `src` ≥ 90%) и
  `uv run basedpyright` — exit 0; frontend `npm run lint`, `npm run typecheck`,
  `npm test`, `npm run build` — exit 0, пересборка `make fe-build && make fe`,
  `npm run test:e2e` для `schedule.spec.ts`; smoke миграции upgrade/downgrade/upgrade
  и `curl`; документация и CHANGELOG обновлены; diff только в write scope.

### Проход 2 — 2026-12-22
- **Вход:** ответы пользователя из «Общего контекста» (сидирование по образцу
  MoneyHelper; вопрос о цветах; только разовые занятия; скрытые дни не реализуем;
  по оси времени ответа нет). Режим прежний — только планирование.
- **Прочитано в MoneyHelper (только чтение):** `wsl.exe -d MoneyHelper_WSL --cd / -- ls -la
  /srv/moneyhelper/backend/src/seeds` (0); `cat` `seeds/__init__.py`, `currencies.py`, `icons.py`,
  `currencies.json` (0); `grep -rln` по `seeds|run_seeding|seeding_enabled|SEEDING_ENABLED` в
  `backend` (0); `src/utils/seeding.py`, `main.py` (`lifespan`), `settings.py`, `.env.example`,
  `pyproject.toml`, `tests/conftest.py`, ревизия `20261002_0010`, `repositories/seeding_lock_repository.py`,
  `core/protocols/repositories/upsert_repository_protocol.py`, `CurrencyRepository.upsert_many`,
  список тестов сидирования (0). Без `--cd` вывод `wsl.exe` пустой. В корневом Makefile и
  compose MoneyHelper упоминаний сидов нет.
- **Как устроено в MoneyHelper:** `seeds/*.json` с явным UUID + `seeds/<ресурс>.py`
  (`SeedSource`, `SeedDefinition`) + `SEED_DEFINITIONS`; `utils/seeding.py`: `seed_from_json`
  (явный UUID обязателен, `upsert_many`), `run_seeding` — одна сессия и транзакция, advisory lock,
  источники по порядку; идемпотентность — `INSERT … ON CONFLICT (id) DO UPDATE`, пропавшие
  записи не удаляются; запуск — `lifespan` при `SEEDING_ENABLED=true` (по умолчанию), миграции —
  раньше; тесты unit на фейке, настройки, infrastructure (повтор, блокировка, откат).
- **Перенос в TeachLoom (design D3, tasks 1.4–1.6, 2.2, 3.3):** `seeds/{__init__.py,calendar_workspaces.py,
  calendar_workspaces.json}`; `utils/seeding.py` с существующим `SessionFactory` и `session.begin()`;
  `UpsertRepositoryProtocol`, `SeedingLockRepositoryProtocol` и `SeedingLockRepository` (ключ
  `7_310_014_216_513_020_014`); `CalendarWorkspaceRepository.upsert_many` (восстанавливает
  `is_deleted = false`, не трогает неизменную строку); `Settings.seeding_enabled`,
  `SEEDING_ENABLED=true` в `.env.example`, вызов в `lifespan`, `SEEDING_ENABLED=false` в
  `tests/conftest.py`; `seeds` в `known-first-party`. Вставка строки в миграции убрана,
  UUID `0c0a1e4d-2026-4c13-8013-000000000001` сохранён; совпадение JSON и `MAIN_WORKSPACE_ID`
  закрепляет unit-тест. Makefile, compose и Dockerfile не меняются: порядок «миграции до старта»
  уже дают `make be-migrate` и `deploy.sh`, переменная приходит через `env_file`.
- **Цвета (ответ пользователю, в scope не добавлено, design D11):** да. В типах
  `@fullcalendar/react@7.2.0` у события — `color`, `contrastColor`, `className`/`class`; у
  календаря — `eventColor`, `eventContrastColor`, `eventClass`, `backgroundEventColor`; свой
  вид — `eventContent`, DOM — `eventDidMount`. Свойств v6 `backgroundColor`/`borderColor`/
  `textColor`/`classNames` и `eventBackgroundColor`/`eventBorderColor`/`eventTextColor`/
  `eventClassNames` в v7 нет.
- **Повторы и шаблоны:** вне scope, только разовые занятия — Non-Goals в proposal и design.
- **Скрытые дни:** принятое толкование — исключены целиком (колонка, маршрут, DTO, сценарии,
  хуки и кнопка UI убраны, неделя — 7 дней пн–вс); в design D9 — только поддержка `hiddenDays`
  библиотекой. DTO пересмотрены: `CalendarWorkspaceWriteRequest {name}` переобоснован как одно
  тело создания и переименования, отдельный DTO дней удалён.
- **Ось времени:** умолчание без изменений (по занятиям недели, иначе 09:00–18:00), снова
  открытый вопрос.
- **Изменённые файлы change:** `proposal.md`, `design.md`, `tasks.md`,
  `specs/calendar-backend/spec.md` (новое требование «Штатное сидирование», удалено
  «Скрытые дни недели»), `specs/calendar-ui/spec.md` (удалено «Скрытие дней недели»);
  `specs/frontend-navigation/spec.md` и `.openspec.yaml` не менялись.
- **Команды (exit code):** `openspec validate 013-calendar --strict` — 1 (предупреждение о
  длине требования «Основной воркспейс»), после разделения требования — 0 («Change
  '013-calendar' is valid»); `rg -n "hidden_weekdays|hidden-weekdays|WeekdaysVisibility|bulk_insert"
  openspec/changes/013-calendar` — 1 (совпадений нет); чтение типов FullCalendar в `/tmp/fc7`
  (0); `sha256sum Makefile services/backend/Makefile` (0, совпадают с эталоном);
  `git status --short` (0).
- **Риски:** backend без таблиц (старт до миграции или `SKIP_MIGRATIONS=true`) не стартует —
  лечится миграцией или `SEEDING_ENABLED=false`; восстановление удалённого вручную основного
  при существующем «Основной» упадёт на уникальном индексе; ошибка JSON сида останавливает
  старт; тестов `infrastructure` нет — повтор и блокировка на живой БД проверяются smoke;
  прежние риски FullCalendar 7 и оси времени сохраняются.
- **Открытые вопросы (change подготовлен по умолчаниям):**
  1. Ось времени: по умолчанию строго по занятиям показанной недели, без занятий 09:00–18:00;
     риск — при одном занятии ось в час ограничивает DnD. Альтернативы — по всем занятиям
     воркспейса; объединение с 09:00–18:00.
  2. Толкование скрытых дней: по умолчанию исключены целиком. Альтернатива — скрытие в UI
     без сохранения.
- **Handoff backend (после команды пользователя):** прежний handoff прохода 1 с изменениями.
  Write scope дополнительно: `services/backend/src/{seeds/**,utils/seeding.py,settings.py}`,
  `services/backend/.env.example`, `services/backend/pyproject.toml` (только `known-first-party`),
  `services/backend/tests/conftest.py`. Вне scope по-прежнему: оба Makefile, compose, Dockerfile,
  `openspec/specs/**`, `docs/tasks/**`, ` M .gitignore`. Критерии: задачи `tasks.md` 1.1–6.1 с
  проверками (включая 1.5–1.6 и smoke 3.3 с повторным стартом и параллельным сидированием);
  `make format` → `make lint` → `make test` (coverage всего `src` ≥ 90%) и
  `uv run basedpyright` — exit 0; frontend `npm run lint`, `npm run typecheck`, `npm test`,
  `npm run build` — exit 0, пересборка frontend-контейнера; README, `docs/instructions/*`,
  CHANGELOG «Не выпущено»; sha256 обоих Makefile без изменений.

### Проход 3 — 2026-12-22
- **Вход:** ответы пользователя, проход 3, из «Общего контекста»: ось 09:00–18:00 с
  расширением по занятиям недели; скрытые дни исключены целиком; реализация разрешена
  (архив, sync specs, релиз, коммит, тег, ветка — по-прежнему нет).
- **Ось времени (design D10, spec `calendar-ui` «Границы оси времени», tasks 4.3, 5.5, 5.7):**
  `start = min(09:00, начало самого раннего занятия вниз до часа)`, `end = max(18:00,
  окончание самого позднего занятия вверх до часа)`. Время суток считается в поясе браузера.
  Занятие обрезается интервалом показанной недели и делится по локальным полуночам; окончание
  в полночь — `24:00:00`. Округление — до целого часа: подписи оси идут по часам, а `snapDuration`
  в 5 минут сохраняет точность DnD. Примеры: нет занятий → 09–18; 10–11 → 09–18; 07:30–08:30 →
  07–18; 17:00–20:15 → 09–21; 17:00–20:00 → 09–20; ср 23:00 – чт 01:00 → 00–24; вс прошлой
  недели 23:00 – пн 01:00 → 00–18. Новый тип `TimeAxisBounds` в `src/types/ui/schedule.ts`.
- **Скрытые дни:** толкование подтверждено. В Non-Goals proposal и design — «скрытие дней
  недели и глобальные настройки расписания — другие задачи». Вопрос снят.
- **Open Questions design:** открытых вопросов нет.
- **Уточнения tasks:** 3.2 — убран повтор пункта документации; 4.3 — полный набор примеров оси;
  5.5 — опции оси из `computeTimeAxisBounds`; 5.7 — E2E-проверка оси (пустая неделя 09–18,
  занятие 19:00–20:15 расширяет ось до 21:00); 6.1 — пересборка обоих контейнеров, `curl` `/health`
  и `/schedule` → `200`, отметка checkbox и повторный `openspec validate`.
- **Изменённые файлы change:** `proposal.md`, `design.md` (D9, D10, Risks, Open Questions,
  Non-Goals), `specs/calendar-ui/spec.md` (требование «Границы оси времени»: 8 сценариев),
  `tasks.md`. `specs/calendar-backend`, `specs/frontend-navigation` и `.openspec.yaml` не менялись.
- **Команды (exit code):** проверка фактов handoff (цели `fe-build`/`fe`/`be-build`/`be`/`be-migrate`
  в Makefile, скрипты `lint`/`typecheck`/`test`/`build`/`test:e2e` в `package.json`,
  `e2e/support/fixtures.ts`, «## Не выпущено» в CHANGELOG) — 0; `openspec validate 013-calendar
  --strict` — 0 («Change '013-calendar' is valid», без предупреждений); `rg -n "hidden_weekdays|
  hidden-weekdays|WeekdaysVisibility|bulk_insert" openspec/changes/013-calendar` — 1 (совпадений
  нет); `sha256sum Makefile services/backend/Makefile` — 0, совпадают с эталоном;
  `git status --short` — 0.
- **Риски:** прежние (молодой FullCalendar 7 и peer `temporal-polyfill`; DnD/resize/ПКМ проверяются
  только в Playwright; backend без таблиц не стартует из-за сидирования; тестов `infrastructure`
  нет — повтор и блокировка сидирования проверяются в smoke). По оси риск снят: она не уже
  09:00–18:00. Вывести занятие за ось перетаскиванием по-прежнему нельзя — для этого есть окно
  создания.
- **Открытые вопросы:** нет; блокирующих вопросов нет.
- **Финальный handoff backend (реализация разрешена).** Вход: задача, этот brief, change
  `013-calendar` (proposal/design/tasks/specs), `agents/backend.md`, `.agents/skills/frontend/SKILL.md`,
  `docs/instructions/{backend,frontend}.md`, skill `smoke`. Порядок — группы `tasks.md` 1 → 6.
  Write scope (только эти пути):
  - backend `services/backend/`: `src/models/{calendar_workspaces.py,calendar_events.py,__init__.py}`;
    `src/migration/versions/20261222_0006_calendar.py`;
    `src/core/entities/{calendar_workspace.py,calendar_event.py,__init__.py}`;
    `src/core/schemas/api/{calendar_workspaces.py,calendar_events.py,__init__.py}`;
    `src/core/protocols/repositories/{calendar_workspace_repository_protocol.py,
    calendar_event_repository_protocol.py,upsert_repository_protocol.py,
    seeding_lock_repository_protocol.py,__init__.py}`;
    `src/repositories/{calendar_workspace_repository.py,calendar_event_repository.py,
    seeding_lock_repository.py,__init__.py}`;
    `src/core/services/{calendar_workspace_service.py,calendar_event_service.py,__init__.py}`;
    `src/depends/{repositories.py,services.py}`; `src/api/{calendar_workspaces.py,calendar_events.py}`;
    `src/seeds/**` (новый пакет); `src/utils/seeding.py`; `src/settings.py`; `src/main.py`;
    `.env.example`; `pyproject.toml` (только `known-first-party` += `seeds`); `tests/**`
    (новые тесты и фейки, `tests/conftest.py` — только `SEEDING_ENABLED=false`).
    `uv.lock` не меняется — новых зависимостей нет;
  - frontend `services/frontend/`: `package.json`, `package-lock.json`; `src/app/schedule/**`;
    `src/app/MainScreenLayout.tsx`, `src/app/MainScreenLayout.test.tsx`; `src/features/schedule/**`;
    `src/features/students/**` (только перенос `formatStudentName` и импорты);
    `src/lib/studentName.ts`, `src/lib/studentName.test.ts`;
    `src/types/api/{calendarWorkspaces.ts,calendarEvents.ts}`; `src/types/ui/schedule.ts`;
    `src/test/**` (только общие заглушки и MSW, если без них нельзя); `e2e/schedule.spec.ts`;
  - документация: `README.md`; `docs/instructions/backend.md`, `docs/instructions/frontend.md`
    (разделы «Расписание (`013_calendar`)»); `docs/CHANGELOG.md` (только «Не выпущено», без bump
    версии); `.agents/skills/frontend/SKILL.md` (только строка стека); checkbox в
    `openspec/changes/013-calendar/tasks.md`; секция `## Backend` этого brief.
  - Вне scope: оба Makefile, `.docker-compose/**`, Dockerfile, `services/backend/.env`,
    `services/backend/uv.lock`, остальные файлы `openspec/changes/013-calendar/**`, `openspec/specs/**`,
    архив, `docs/tasks/**`, ` M .gitignore`, чужие секции brief; коммит, ветка, тег, релиз.
  Критерии готовности: все пункты `tasks.md` 1.1–6.1 отмечены, их проверки выполнены;
  backend `make format` → `make lint` → `make test` (coverage всего `src` ≥ 90%, без новых
  `omit`) и `uv run basedpyright` — exit 0; frontend `npm run lint`, `npm run typecheck`,
  `npm test`, `npm run build` — exit 0; `npm run test:e2e` для `schedule.spec.ts` — проходит;
  smoke 3.3 (миграция, сидирование и повторный старт, параллельный `run_seeding`, восстановление
  основного, downgrade/upgrade, `curl` маршрутов) — коды записаны; пересобраны и запущены backend
  и frontend контейнеры (`make be-build && make be`, `make fe-build && make fe`), `/health` и
  `/schedule` → `200`; README, `docs/instructions/*`, CHANGELOG «Не выпущено» обновлены;
  `openspec validate 013-calendar --strict` — exit 0; sha256 обоих Makefile совпадают;
  `git status --short` — изменения только в write scope.

### Проход 4 — 2026-12-22
- Основание: Router, проход 4, и прямые уточнения пользователя к `docs/tasks/013_calendar.md`.
  HEAD `808b8bd`, `git status --porcelain=v1 -uall` — 104 строки до и после правок;
  sha256 обоих Makefile, `.gitignore` и исходной задачи совпадают с baseline.
- В `openspec/changes/013-calendar/` обновлены `proposal.md`, `design.md` (D2, D13),
  `specs/calendar-ui/spec.md` и `tasks.md`. Прежние 24 отметки сохранены, 7.1–7.6 открыты.
  Создание воркспейса — вариант селектора, «+» — у края строки даты каждой колонки,
  ПКМ → только «Удалить занятие» → прежнее подтверждение. В форме один поиск Г:/У:;
  вид и UUID различают участников. При выборе начала +1 час подставляется в поле,
  при сохранении не вычисляется. Существующая проверка `end > start` на дате колонки
  блокирует 23:30 → 00:30, ручное исправление на 23:55 допустимо.
- API, DTO, владельцы операций `CalendarWorkspaceService`/`CalendarEventService`, DI
  и правила сервисов не меняются. Новые доменные типы и зависимости не нужны.
- `openspec list --json`, `openspec status --change 013-calendar --json` — exit 0.
  `openspec validate 013-calendar --strict` — exit 1 (текст требования длиннее 500 знаков),
  после выделения требования об окончании — exit 0.
- Для router → backend: только `services/frontend/src/features/schedule/**` с тестами,
  `services/frontend/src/types/ui/schedule.ts`, `services/frontend/e2e/schedule.spec.ts`,
  `docs/instructions/frontend.md`, `README.md`, `docs/CHANGELOG.md` («Не выпущено»),
  отметки 7.1–7.6 и `## Backend` этого brief. Приёмка — сценарии `calendar-ui`,
  проверки 7.1–7.6 с пересборкой frontend и независимый gate. Вопросов нет.
  Реализация, делегирование и релиз в этот проход planner не входят.

### Проход 5 — 2026-12-22
- Основание: Router, проход 5, и два уточнения пользователя об общем upsert и границах ядра.
  HEAD `808b8bd`, `git status --porcelain=v1 -uall` — 112 путей, sha256 обоих Makefile,
  `.gitignore`, задачи и `services/backend/.env` совпадают с проходом 4.
- В `openspec/changes/013-calendar/` уточнены `proposal.md`, `design.md` (D3, протоколы,
  проверки), `specs/calendar-backend/spec.md`, добавлена группа 8 в `tasks.md`.
  `openspec status --change 013-calendar --json`, `openspec list --json` и
  `openspec validate 013-calendar --strict` — exit 0; 30 прежних отметок, 4 новых задачи.
- Сейчас upsert дублируется в фейке, а утилита зависит от двух протоколов ядра.
  Решение: общий `AbstractRepository.upsert_many`, функция блокировки в репозитории,
  прямой вызов из утилиты без реестра. Не расширять `BaseRepositoryProtocol` и фейки.
  Защита UUID остаётся в `CalendarWorkspaceService`; API, DTO, владельцы и DI по D6 прежние.
- Точный scope backend относительно `services/backend/src/`:
  `repositories/{abstract_repository,calendar_workspace_repository,seeding_lock_repository,__init__}.py`,
  `core/protocols/repositories/{calendar_workspace_repository_protocol,__init__}.py`,
  удалить `core/protocols/repositories/{upsert_repository_protocol,seeding_lock_repository_protocol}.py`,
  `utils/seeding.py`, `main.py` (только импорт и вызов), `seeds/__init__.py`, удалить `seeds/calendar_workspaces.py`.
  От корня: `services/backend/tests/calendar_fakes.py` (убрать upsert),
  `services/backend/tests/unit/{test_calendar_repositories,test_seeding}.py`,
  `docs/instructions/backend.md` (сидирование), `docs/CHANGELOG.md` («Не выпущено»),
  отметки 8.1–8.4 в `openspec/changes/013-calendar/tasks.md`, `## Backend` этого brief.
- Приёмка: 8.1–8.4, особенно отсутствие записи при неизменных данных, восстановление,
  транзакционная блокировка и откат. Вне scope: JSON, настройки, миграции, API, frontend,
  Makefile, 014 и релиз. Открытых вопросов нет; далее backend и независимый gate через router.

### Проход 6 — 2026-12-22 (синхронизация и архивация)
- Основание: Router, проход 6, фактический PASS quality_gate (проход 3) и прямая команда
  пользователя «Синхронизируй, архивируй, коммить. Без пуша и повышения версии».
  База до прохода: HEAD `808b8bd`, `git status --porcelain=v1 -uall` — 110 путей,
  контрольные суммы `Makefile`, `services/backend/Makefile`, `.gitignore` и
  `docs/tasks/013_calendar.md` без изменений. Все 34/34 задачи `013-calendar/tasks.md`
  отмечены выполненными.
- Синхронизированные main specs (по `openspec-sync-specs`, без delta-заголовков и `TBD`):
  - `openspec/specs/calendar-backend/spec.md` — создан с русским `## Purpose` и 16 требованиями (37 сценариев);
  - `openspec/specs/calendar-ui/spec.md` — создан с русским `## Purpose` и 16 требованиями (33 сценария);
  - `openspec/specs/frontend-navigation/spec.md` — обновлены требования «Верхнее главное меню» и «Раздел «Ученики»», добавлено требование «Раздел «Расписание»», незатронутые требования и `## Purpose` сохранены без изменений.
- Архивация (по `openspec-archive-change`): `openspec/changes/013-calendar` (включая `.openspec.yaml`)
  перемещён в `openspec/changes/archive/2026-12-22-013-calendar`; параллельный change
  `014-calendar-templates` не затронут.
- Команды и результаты:
  - `openspec status --change "013-calendar" --json` — exit 0 (`isComplete: true`);
  - `openspec instructions archive --change "013-calendar" --json` — exit 0;
  - `openspec instructions specs --change "013-calendar" --json` — exit 0;
  - `openspec validate --specs --strict` — exit 0 (27 passed, 0 failed);
  - проверка `rg -n '^## (ADDED|MODIFIED|REMOVED|RENAMED) Requirements' openspec/specs/` и поиск `TBD` в `openspec/specs/` — совпадений нет;
  - `openspec validate --all --strict` — exit 0 (28 passed, 0 failed);
  - `openspec list --json` — exit 0 (в активных остаётся только `014-calendar-templates`).
- Передача router: синхронизация и архивация `013-calendar` завершены; версия `0.2.0`,
  `docs/CHANGELOG.md`, `README.md`, `services/**`, `014-*`, `.gitignore` и оба `Makefile`
  не изменялись; `git add`/`git commit`/`git tag`/`git push` не выполнялись.

## Backend
### Проход 1 — backend-API — 2026-12-22
- **Объём:** группы 1–3 `tasks.md` (backend). Отмечены 1.1–1.6, 2.1–2.3, 3.1, 3.3. **3.2 не
  отмечен:** `docs/instructions/backend.md` обновлён, а ссылка в `README.md` и запись в
  `docs/CHANGELOG.md` вне write scope этого исполнителя — готовый текст передан в финальном ответе,
  отметку ставит итоговый шаг после их внесения.
- **Изменённые файлы (`services/backend/`) и причины:**
  - `src/models/{calendar_workspaces,calendar_events}.py`, `src/models/__init__.py` — таблицы D1
    (FK `RESTRICT`, частичные индексы `WHERE is_deleted = false`, без `CheckConstraint`);
  - `src/migration/versions/20261222_0006_calendar.py` — только схема, без данных и без импорта
    кода приложения; downgrade удаляет индексы и таблицы;
  - `src/core/entities/{calendar_workspace,calendar_event}.py`, `__init__.py` — Entity D5
    (обрезка наименования, ровно один участник, пояс обязателен, UTC, порядок и ≤ 24 ч);
  - `src/core/schemas/api/{calendar_workspaces,calendar_events}.py`, `__init__.py` — DTO D6;
  - `src/core/protocols/repositories/{calendar_workspace,calendar_event,upsert,seeding_lock}_repository_protocol.py`,
    `__init__.py` — протоколы D3/D7;
  - `src/repositories/{calendar_workspace,calendar_event,seeding_lock}_repository.py`, `__init__.py` —
    SQL: чтения `*_active`, пересечение `starts_at < to AND ends_at > from`, условные
    `UPDATE … WHERE is_deleted = false RETURNING`, `upsert_many` (`ON CONFLICT (id) DO UPDATE … WHERE`
    «имя изменилось или строка удалена»), ключи блокировок `…_013` и `…_014`;
  - `src/core/services/{calendar_workspace,calendar_event}_service.py`, `__init__.py` — сервисы D7;
  - `src/depends/{repositories,services}.py` — 2 фабрики репозиториев и 5 фабрик сервисов по D6;
  - `src/api/{calendar_workspaces,calendar_events}.py`, `src/main.py` — роутеры и `run_seeding`
    в `lifespan` при `SEEDING_ENABLED`;
  - `src/seeds/{__init__.py,calendar_workspaces.py,calendar_workspaces.json}`, `src/utils/seeding.py` —
    штатное сидирование D3;
  - `src/settings.py` (`seeding_enabled`, default `True`), `.env.example` (`SEEDING_ENABLED=true`),
    `pyproject.toml` (`seeds` в `known-first-party`);
  - `tests/`: новые `calendar_fakes.py`, `unit/test_calendar_{storage,repositories,workspace_service,
    event_service,schemas}.py`, `unit/test_seeding.py`, `api/test_calendar_{workspaces,events}.py`;
    правки `conftest.py` (`SEEDING_ENABLED=false`), `api/test_errors.py` (8 маршрутов в списке `401`),
    `unit/test_student_storage.py` (единственная голова теперь `20261222_0006`).
  - `docs/instructions/backend.md` — раздел «Расписание (`013_calendar`)»; `tasks.md` — checkbox.
- **Команды (exit code), из `services/backend`:** `uv run alembic -c alembic.ini heads` — 0
  (`20261222_0006 (head)`, единственная); `make format` — 0, `git diff --stat` после него без
  изменений (новый только `tests/unit/test_calendar_schemas.py`); `make lint` — 0 (mypy 163+ файлов
  без ошибок, flake8 чисто); `make test` — 0, **547 passed**, coverage всего `src` **99.38%**
  (новых `omit` нет; новые модули 100%); `uv run basedpyright` — 0 (0 errors, 0 warnings).
  Из корня: `openspec validate 013-calendar --strict` — 0; `sha256sum Makefile
  services/backend/Makefile` — 0, совпадают с эталоном.
- **Миграция и контейнер:** `make be-migrate` — 0 (`20261221_0005 -> 20261222_0006`);
  `make be-build` — 0; `make be` — 0; backend `healthy`.
- **Smoke (2026-12-22 12:49–12:57 МСК, адрес из `docker compose … port backend-service 8000` →
  `http://127.0.0.1:8400`; вход `POST /auth/login` документированным dev-паролем, cookie только
  в переменной процесса, в вывод и файлы не попадала):**
  - остановка backend → `alembic downgrade 20261221_0005` — 0 (обе таблицы удалены, `students`/
    `student_groups` на месте) → `make be-migrate` — 0, `calendar_workspaces` = 0 строк,
    `calendar_events` = 0 → `make be-build && make be` — 0/0, `/health` → `200`, ровно 1 строка
    «Основной» `0c0a1e4d-…-000000000001`;
  - рестарт backend — 0, `/health` → `200`, по-прежнему 1 строка, `updated_at` не изменился;
  - два параллельных `docker exec teachloom-backend-service uv run --no-sync python -c …run_seeding…`
    — exit 0 и 0, 1 строка, `updated_at` не изменился;
  - ручной `UPDATE … SET is_deleted = true` основного → рестарт → `is_deleted = false`,
    `deleted_at = NULL`, 1 строка;
  - `downgrade 20261221_0005` — 0 → `upgrade head` (`make be-migrate`) — 0 → рестарт → строка
    основного снова создана;
  - HTTP: без cookie `GET /calendar-workspaces` → `401`; список → `200` (основной первым,
    `is_main = true`); создание « Smoke 013 » → `200` (`name` обрезан); дубликат «smoke 013» → `400`;
    «   » → `400`; «основной» → `400`; переименование основного (то же имя) → `400` «Основной
    воркспейс нельзя переименовать»; удаление основного → `400` «Основной воркспейс нельзя удалить»;
    смена регистра своего имени → `200`; занятие с учеником `10:00+03:00–11:00+03:00` → `200`,
    `07:00:00Z–08:00:00Z`; пересекающееся занятие с группой → `200`; без участника → `400`; время
    без пояса → `400`; `ends_at == starts_at` → `400`; неделя → `200` (2 занятия по началу);
    `to <= from` → `400`; интервал 43 суток → `400`; неизвестный воркспейс → `404`; перенос →
    `200` (участник прежний); удаление занятия → `200`, повтор → `404`; перенос удалённого → `404`;
    `DELETE /calendar-events/not-a-uuid` → `400`; невалидное тело → `400`; `PUT` → `400`;
    `"422"` в `/openapi.json` — 0 вхождений; удаление «SMOKE 013» → `200`, повтор → `404`; создание
    занятия и переименование в удалённом → `404`/`404`.
  - БД: «SMOKE 013» и оба занятия — `is_deleted = true`, `deleted_at` заполнен (второе занятие
    удалено каскадом воркспейса); физический `DELETE` воркспейса с занятиями отклонён FK
    `fk_calendar_events_workspace_id_calendar_workspaces` (exit 1, строки на месте). Основной
    воркспейс активен. Тестовые данные мягко удалены. Данные прерванного предыдущего прогона smoke
    удалены откатом миграции (только smoke-строки).
- **Риски:** без таблиц (миграции не применены или `SKIP_MIGRATIONS=true` на новой БД) backend не
  стартует из-за сидирования — порядок «миграции до старта» описан в `docs/instructions/backend.md`;
  тестов `infrastructure` с реальной БД нет — повтор, блокировка и восстановление сидирования
  проверены только smoke; уникальность имени с «ё»/«е» обеспечивает сервис под advisory lock, индекс
  БД — только `lower(name)`.
- **Не проверялось:** frontend и E2E (зона backend-UI); `deploy.sh` на сервере; поведение при
  ошибке источника сидирования на живой БД (покрыто unit-тестом отката). Временные логи
  `/tmp/{seed1,seed2}.log`, `/tmp/smoke013_ids` (без секретов, вне репозитория) удалить не удалось:
  инструмент удаления в среде отклонён.
- **`.env`:** правка `services/backend/.env` не нужна — `SEEDING_ENABLED` по умолчанию `True`.

### Проход 1 — backend-UI — 2026-12-22
- **Статус:** группы 4–5 выполнены, кроме исключений шага: README/CHANGELOG, прогон
  `npm run test:e2e` и Playwright-проверка 5.6 против контейнеров, отметки в `tasks.md` —
  итоговый шаг. Шаг выполнялся в двух сессиях: первая прервалась из-за недоступности
  инструментов среды, вторая продолжила работу на тех же файлах.
- **Пакеты (4.1):** `@fullcalendar/react` 7.2.0 (точная), `temporal-polyfill` 1.0.9
  (`^1.0.9`), `dayjs` 1.11.23 (`^1.11.23`); `@fullcalendar/core@7.2.0` — только транзитивно;
  пакетов v6 в `package.json` нет; `npm ls @fullcalendar/react temporal-polyfill dayjs` — 0.
- **Файлы (`services/frontend`):** `package.json`, `package-lock.json` — зависимости;
  `src/lib/studentName.ts` (+test) — общий `formatStudentName` (design D12), удалён из
  `features/students/services/students.ts` (+test), импорты в `StudentFormModal.tsx`,
  `StudentsTable.tsx`, `GroupMembersEditor.tsx`; `src/types/api/{calendarWorkspaces,calendarEvents}.ts`,
  `src/types/ui/schedule.ts` — типы; `src/features/schedule/services/*` (+tests) — Zod, API,
  неделя, `computeTimeAxisBounds`, подписи участников; `features/schedule/hooks/*` (+test) —
  семь хуков D12; `features/schedule/ui/*` (+tests) — экран, селектор, окна, `WeekSwitcher`,
  `WeekCalendar`, `schedule.css`; `features/schedule/app/page.tsx`, `src/app/schedule/page.tsx` —
  маршрут; `src/app/MainScreenLayout.tsx` (+test) — пункт «Расписание»; `e2e/schedule.spec.ts` —
  сценарий 5.7 и проверка прокрутки 5.6. Вне `services/frontend`:
  `docs/instructions/frontend.md` (раздел «Расписание (`013_calendar`)», меню в 011/012,
  перенос `formatStudentName`), `.agents/skills/frontend/SKILL.md` (строка стека).
- **Команды (exit code):** первый полный прогон: `npm run lint` — 0, `npm run typecheck` — 2
  (TS2345 в двух тестах сервисов, исправлено типом `JsonBodyType`), `npm test` — 1 (нестабильный
  `StudentsScreen` «удаляет ученика только после подтверждения», `pointer-events: none`;
  отдельно 3 прогона — 13/13), `npm run build` — 1 (те же TS2345). Итоговый прогон:
  `npm run lint` — 0, `npm run typecheck` — 0, `npm test` — 0 (43 файла, 317 тестов),
  `npm run build` — 0 (маршрут `/schedule` статический). `ScheduleScreen.test.tsx` — 16/16 в трёх
  прогонах подряд. Поиск `@/features/` вне `src/app` — пусто (`rg` exit 1).
  `npx playwright test --list e2e/schedule.spec.ts` — 2 теста (не запускались).
  Из корня `make fe-build` — 0, `make fe` — 0; контейнер `teachloom-frontend-service`, порт
  `3400` (`docker port`); `GET /schedule`, `/schedule?week=2026-12-21`, `/` — 200 (Python
  `urllib`: `curl` на хосте нет). `sha256sum Makefile services/backend/Makefile` — совпадают с эталоном.
- **Причина падений `ScheduleScreen.test.tsx` из первой сессии:** в тестовой среде
  `@rc-component/util` выдаёт всем элементам `id="test-id"`, поэтому имя окна по
  `aria-labelledby` вычислялось от поля Select; значение Select antd 6.7 лежит в
  `.ant-select-content` (`title`). Тест ищет окна по `.ant-modal-title`, переключатель
  `Segmented` — по `label`, ошибки формы — `findByText` (`onFinish` antd асинхронный). Код экрана
  не менялся.
- **Риски:** снятие `aria-hidden` с содержимого заголовка дня в `dayHeaderDidMount` опирается
  на внутреннюю разметку FullCalendar 7; ошибка загрузки учеников или групп показывается как
  ошибка экрана с «Повторить» (иначе все подписи стали бы «удалён») — толкование; при выборе
  основного воркспейса параметр `workspace` убирается из адреса (сценарии spec выполняются);
  e2e опирается на атрибуты FullCalendar 7 (`data-time`, `role="columnheader"`/`"cell"`,
  `data-date`) и находит ручку изменения окончания по курсору `ns-resize` (классы v7 хешированы) —
  селекторы и шаги DnD могут потребовать подстройки при первом прогоне; нестабильный тест
  `StudentsScreen` под нагрузкой полного прогона (не менялся этим шагом).
- **Не проверялось:** `npm run test:e2e` и Playwright 5.6 против контейнеров, работа UI с живым
  backend API (реализуется параллельно), README/CHANGELOG, отметки `tasks.md`. Временные логи —
  `/tmp/ui013/` (вне репозитория, без секретов).
### Проход 1 — backend-final — 2026-12-22
- **Статус:** итоговый шаг выполнен, кроме отметки 6.1: на итоговом дереве `npm test`
  нестабилен из-за существующего теста «Учеников» (воспроизводится на HEAD `808b8bd` без 013,
  см. «Риски»). Отмечены 3.2, 4.1–4.3, 5.1–5.8; **6.1 не отмечен** — нужно решение router/planner.
- **Изменённые файлы (этот шаг) и причины:**
  - `services/frontend/e2e/schedule.spec.ts` — первый прогон 5.7 падал по тайм-ауту 60 с:
    1) `fillTime` подтверждал время клавишей Enter, а в окне занятия (`TimePicker`
    `needConfirm={false}` внутри `Form`) Enter отправлял форму до нажатия «Создать» — заменено на
    Tab (значение фиксируется при потере фокуса); 2) растягивание вечернего занятия тянуло ручку за
    нижнюю границу видимой области сетки (при 1280×800 сетка FullCalendar 584 px видимых из 600 px
    прокручивается внутри себя — это заложенное поведение 5.6), где FullCalendar не находит слот —
    добавлен `scrollGridToBottom` перед растягиванием; 3) очистка из `finally` после тайм-аута
    выполнялась на закрытом контексте и данные оставались — перенесена в `test.afterEach` (реестр
    `created`). Шаги и проверки сценария не сокращались; код продукта не менялся;
  - `README.md` — FullCalendar 7 в стеке frontend, ссылка на разделы «Расписание (`013_calendar`)»
    обеих инструкций;
  - `docs/CHANGELOG.md` — запись «Расписание (`013_calendar`)» под «Не выпущено» (backend,
    сидирование, frontend), без bump версии;
  - `openspec/changes/013-calendar/tasks.md` — отметки 3.2, 4.1–4.3, 5.1–5.8 (узкий patch).
  `docs/instructions/*.md` и `.agents/skills/frontend/SKILL.md` этим шагом не менялись (проверено:
  diff SKILL.md — только строка стека).
- **Контейнеры (из корня, адреса из `docker port`):** `make be-build` — 0, `make be-migrate` — 0
  (сборка перед миграцией, чтобы миграция шла на актуальном образе; голова уже `20261222_0006`),
  `make be` — 0; `make fe-build` — 0, `make fe` — 0. Backend `127.0.0.1:8400` (`8000/tcp`),
  frontend `127.0.0.1:3400`. Исходники `src` в backend-контейнере совпадают с деревом (sha256 по
  списку файлов). Финальная пересборка после всех правок: `make be-build` — 0, `make be` — 0
  (образ не изменился, контейнер `Running`), `make fe-build` — 0, `make fe` — 0 (контейнер
  пересоздан). HTTP (Python `urllib`, `curl` на хосте нет): `GET :8400/health` → `200`
  `{"status":"ok"}`, `GET :3400/schedule` → `200`, `/students` → `200`, `/` → `200`.
- **E2E (`npm run test:e2e`, chromium, против контейнеров):**
  - `e2e/schedule.spec.ts` до правок — exit 1: 5.6 (прокрутка) ✓, 5.7 ✗ (тайм-аут; данные прогона
    и прерванного запуска удалены вручную через API, мягкое удаление);
  - после правок — exit 0, 2 passed (5.7 — 5.1 с, 5.6 — 1.1 с);
  - проверка очистки: прогон с `--timeout=3000` (искусственный тайм-аут 5.7) — после него тестовых
    воркспейсов и учеников нет, т. е. `afterEach` удаляет данные и при тайм-ауте;
  - весь набор — exit 0, **6 passed** (schedule ×2, smoke ×4: меню и проекты, отключённая и
    включённая защита, `/health`); повтор после финальной пересборки frontend — exit 0, 6 passed.
    После прогонов активен только «Основной», учеников `E2E*` нет. E2E-тестов «Учеников» в наборе нет
    (меню проверяет `smoke.spec.ts`).
- **Группа 6 (6.1), подряд на итоговом дереве:** backend — `make format` — 0 («164 files left
  unchanged», `git diff --stat` и `git status` в `services/backend` до/после совпадают),
  `make lint` — 0 (mypy 164 файла без ошибок, flake8 чисто), `make test` — 0, **547 passed**,
  coverage всего `src` **99.38%**, `uv run basedpyright` — 0 (0 errors, 0 warnings). Frontend —
  `npm run lint` — 0, `npm run typecheck` — 0, `npm test` — **1** (316/317), повтор — **1**
  (316/317), третий — 0 (43 файла, 317 passed); `npm run build` — 0 (`/schedule` статический).
  Падал только `StudentsScreen` «удаляет ученика только после подтверждения» (`pointer-events: none`).
- **Нестабильный тест «Учеников» (факты):** изолированно `npx vitest run
  src/features/students/ui/StudentsScreen.test.tsx` ×3 — 0, 1, 0. Исходное дерево HEAD (`git archive`
  в `/tmp`, общий `node_modules`) `npm test` ×3: в одном прогоне падает тот же тест с той же ошибкой
  (во всех трёх ещё `src/test/heartbeat.test.ts` — артефакт копии: нет `.docker-compose/nginx/heartbeat.js`
  вне репозитория). Тест не менялся в 013 (последняя правка — коммит 012), файл вне write scope
  (`src/features/students/**` — только перенос `formatStudentName`), не правился.
- **Прочие проверки:** `npm ls @fullcalendar/react temporal-polyfill dayjs` — 0 (7.2.0, 1.0.9, 1.11.23),
  пакетов v6 в `package.json` нет; `rg '@/features/' src` вне `src/app` — 1 (пусто);
  `npx eslint e2e/schedule.spec.ts` — 0, `npx tsc --noEmit` — 0; `openspec validate 013-calendar
  --strict` — 0; `sha256sum Makefile services/backend/Makefile` — совпадают с эталоном
  (`90a58342…2615`, `e5ad6642…e594`); ` M .gitignore` сохранён (+2 строки, не тронут);
  `openspec/specs/**` — без изменений; `git status --short` — только пути из write scope planner
  (проход 3), чужой `.gitignore` и `?? docs/tasks/013_calendar.md`.
- **Риски:** нестабильный `StudentsScreen` блокирует стабильный exit 0 `npm test` (до 013 тоже);
  e2e опирается на внутреннюю разметку FullCalendar 7 (`data-time`, `role`, курсор `s-resize`
  ручки); Enter в поле времени окна занятия отправляет форму (стандартное поведение формы, не
  требование spec — для сведения planner); при 1280×800 последние ~16 px сетки видны только после
  прокрутки внутри календаря (заложено 5.6).
- **Не проверялось:** `deploy.sh` на сервере; ручная проверка UI глазами (только Playwright);
  smoke 3.3 не повторялся (выполнен backend-API, backend-код этим шагом не менялся). Временные
  файлы `/tmp/final013/` (логи, отладочные скрипты Playwright, копия HEAD frontend) вне репозитория,
  без секретов; удалить не удалось — `rm` в среде отклонён.
- **Handoff → router → quality_gate:** реализация 013 готова к gate с открытым вопросом по 6.1:
  решение router/planner — разрешить правку `StudentsScreen.test.tsx` (расширить write scope) или
  принять известную нестабильность и отметить 6.1. Коммит, архив, sync specs, релиз не выполнялись.
- **Дополнение — стабилизация теста «Учеников» (решение router, scope расширен на
  `services/frontend/src/features/students/ui/StudentsScreen.test.tsx`):**
  - **Причина:** не анимация модалки (`motion: false` в тесте уже был). Падал первый клик по строке
    дерева сразу после `waitTreeLoaded()` (на HEAD и в 013 — строки 385 и 199, т. е. разные тесты).
    `Spin` таблицы antd 6 хранит `spinning` в собственном состоянии и снимает его в `useEffect`
    после коммита строк; пока эффект не выполнен (под нагрузкой), контейнер строк имеет класс
    `.ant-spin-spinning` с `pointer-events: none`, а `waitTreeLoaded` ждал только текст «Без группы».
  - **Исправление:** `waitTreeLoaded` дополнительно ждёт исчезновения `.ant-spin-spinning`
    (`waitFor`, таймаут по умолчанию), с комментарием о причине. Проверки тестов, `retry`/`skip`,
    таймауты и код продукта не менялись.
  - **Команды (exit code), `services/frontend`:** `npx vitest run src/features/students/ui/StudentsScreen.test.tsx`
    ×10 — 0 каждый (13/13; до правки ×3 — 0, 1, 0); `npm run lint` — 0; `npm run typecheck` — 0;
    `npm test` ×5 подряд — 0, 0, 0, 0, 0 (43 файла, 317 passed каждый); `npm run build` — 0.
  - **6.1 отмечен:** backend-цепочка (format/lint/test 547 passed, 99.38%/basedpyright — 0) выполнена
    на итоговом дереве, backend после неё не менялся (`git status` `services/backend` совпадает);
    контейнеры пересобраны после последней правки кода фичи; эта правка — только unit-тест, в образ
    не влияет, пересборка frontend не требуется (не выполнялась). HTTP повторно: `:8400/health` → `200`,
    `:3400/schedule` → `200`. `openspec validate 013-calendar --strict` — 0 (после отметки);
    sha256 обоих Makefile совпадают с эталоном; ` M .gitignore` сохранён; `openspec/specs/**` без
    изменений. Все пункты 1.1–6.1 отмечены.
  - **Handoff → router → quality_gate:** открытых вопросов нет. Коммит, архив, sync specs, релиз не
    выполнялись.

### Проход 2 — backend-UI — 2026-12-22
- По Router/Planner, проход 4: выполнены 7.1–7.6, D13 и `calendar-ui` без изменений API.
  `WorkspaceSelect` открывает создание последним пунктом без смены выбора до успеха.
  `WeekCalendar`, `schedule.css`, `ScheduleScreen` и `src/types/ui/schedule.ts`: «+» справа
  в строке даты, ПКМ передаёт ID и координаты для меню с единственным пунктом удаления.
  `CalendarEventFormModal`: поиск Г:/У: с ключом из типа и UUID, окончание +1 час
  при выборе начала, сохранение ручной правки, прежняя проверка границ дня.
  Обновлены `README.md`, `docs/instructions/frontend.md`, «Не выпущено» `docs/CHANGELOG.md`.
- `WeekCalendar.test.tsx`, `ScheduleScreen.test.tsx`: сначала `npm run typecheck` — 1
  на старом вызове заглушки, `npm test -- src/features/schedule/ui` — 1 из-за повторов
  текста Ant Design; после уточнения заглушки и проверки выбранного значения — 0 (23/23).
  `e2e/schedule.spec.ts`: первые прогоны — 1 (отступ «+» 42,78 px, подсчёт вместе с навигацией,
  затем таймаут клика). Диагностика `DEBUG=pw:api npm run test:e2e -- schedule.spec.ts --timeout=18000`
  — 1, меню вне viewport. Растянута обёртка FullCalendar, проверка единственного пункта
  привязана к контекстному меню, якорь Ant Design получил размер 1×1 px, добавлена
  проверка видимости пункта целиком. Итоговый прогон без переопределения таймаута.
- Итог в `services/frontend`: `npm run lint` — 0, `npm run typecheck` — 0, `npm test` — 0
  (43 файла, 320/320), `npm run build` — 0. Из корня `make fe-build` — 0, `make fe` — 0,
  `docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400`
  — 0 (`0.0.0.0:3400`). Во frontend `npm run test:e2e -- schedule.spec.ts` — 0 (Chromium 2/2,
  семь дат и позиции кнопок, создание, DnD, resize, ПКМ, один DELETE по ID, прокрутка).
  `curl -fsS -o /dev/null -w '%{http_code}' http://127.0.0.1:3400/schedule` — 0, HTTP 200.
  `openspec validate 013-calendar --strict` — 0 до и после отметок 7.x, `git diff --check` — 0.
- HEAD `808b8bd`, `git status --porcelain=v1 -uall` — 0, исходные 104 строки плюс появившиеся
  параллельно файлы 014 (не трогал). SHA256 обоих Makefile, `.gitignore` (` M`) и задачи
  совпали с baseline. Сводный SHA256 списка контрольных сумм исходных файлов вне scope
  (без новых файлов 014) до и после — `7c1d60db7b06d6ed8250fb053dd7b43f813feef582c5e2022f8a6ee52b348d65`.
  Блокеров нет. Передача router для независимого quality_gate; без коммита, архива и релиза.

### Проход 3 — backend-API — 2026-12-22
- Основание: Router/Planner проход 5, задачи 8.1–8.4 change `013-calendar`, design D3. Роль — backend-API,
  только реализация, без делегирования. Scope — по списку planner (JSON, настройки, миграции, API, frontend,
  Makefile, `.env`, `.gitignore`, 014 не менялись); Makefile и `.gitignore` sha256 совпадают с baseline.
- Решения: `upsert_many(items: Sequence[E])` перенесён в `AbstractRepository` без переопределений; `UpsertRepositoryProtocol`
  и `SeedingLockRepositoryProtocol` удалены вместе с экспортами и наследованием; `BaseRepositoryProtocol`, протоколы
  ресурсов и сервисные фейки методов сидирования не имеют. `SeedingLockRepository` заменён функцией
  `acquire_seeding_lock(session)` (ключ `…_014` прежний). `utils/seeding.py`: `read_calendar_workspaces(path)` и
  `run_seeding(*, session_factory=SessionFactory)` — одна сессия и транзакция, блокировка до чтения JSON и записи,
  без реестра и классов описания; `lifespan` вызывает `await run_seeding()`. `seeds/` — данные и пустой `__init__.py`,
  `seeds/calendar_workspaces.py` удалён. Общий upsert строится по `item.model_dump()` и колонкам `table`: `id`,
  `created_at` не обновляются, сравнение `IS DISTINCT FROM` по данным, `updated_at` меняется только при изменении,
  строка с `is_deleted` восстанавливается, при отсутствии изменяемых колонок — `ON CONFLICT DO NOTHING`.
- Файлы: `repositories/{abstract_repository,calendar_workspace_repository,seeding_lock_repository,__init__}.py`,
  `core/protocols/repositories/{calendar_workspace_repository_protocol,__init__}.py` (два протокола удалены),
  `utils/seeding.py`, `main.py`, `seeds/__init__.py` (удалён `seeds/calendar_workspaces.py`);
  `tests/calendar_fakes.py`, `tests/unit/{test_calendar_repositories,test_seeding}.py`,
  `docs/instructions/backend.md`, `docs/CHANGELOG.md`, отметки 8.1–8.4 в `tasks.md`, эта секция.
- Проверки в `services/backend` (после последней правки): `make format` — 0; `make lint` (mypy 161 файл, flake8) — 0;
  `make test` — 0, 554 passed, покрытие `src` 99.38 % (порог 90 %); `uv run basedpyright` — 0 (0 errors, 0 warnings).
  `openspec validate 013-calendar --strict` — 0. По пути: первый `make format` (E501 в тесте) и `make lint` (W391
  в `seeds/__init__.py`) падали — исправлено, повтор зелёный. Новые unit-тесты: SQL upsert для воркспейсов, пакета
  из двух строк, событий (`NULL`-колонки), таблицы без soft delete и без изменяемых колонок, пустой пакет без запроса;
  сидирование — явный UUID, совпадение id с Entity, JSON и константы сервиса, порядок `open/begin/lock/upsert/commit`,
  откат при ошибке записи, чтения источника и блокировки, прерывание старта в `lifespan`, `SEEDING_ENABLED=false`,
  отсутствие сидирования и `upsert` в `core`, `BaseRepositoryProtocol` без `upsert_many`.
- Smoke (skill `smoke`, консоль, без скриптов): изолированный контейнер `postgres:17`
  `teachloom-smoke-013-p5` (пользователь/БД `smoke`, порт на `127.0.0.1`, не БД `teachloom-db`), `alembic upgrade head` — 0.
  Первый `run_seeding()` — 0, 1 строка «Основной» `0c0a1e4d-…-000000000001`; повтор — 0, строка и `updated_at`
  не изменились; 4 параллельных `run_seeding()` — все 0, по-прежнему 1 строка, `updated_at` не менялся; сторонняя строка
  вставлена, после повторов `xmin` и `updated_at` обеих строк не менялись; ручной `is_deleted = true` основного →
  запуск → `is_deleted = false`, `deleted_at = NULL`, `updated_at` обновлён, сторонняя строка не тронута; ручное
  переименование основного → запуск → снова «Основной». Затем `uvicorn main:app` (то же изолированное подключение)
  с `SEEDING_ENABLED=true` после ручного удаления основного: `/health` — 200, `GET /calendar-workspaces` — 200, ответ
  `[{"id":"0c0a1e4d-…-000000000001","name":"Основной","is_main":true},{"id":"11111111-…","name":"Сторонний","is_main":false}]`
  (форма прежняя, `TEACHER_PASSWORD_HASH` пуст — защита отключена). Контейнер остановлен (`--rm`), uvicorn завершён,
  пользовательская БД, `docker compose`-сервисы и `.env` не использовались. Лог `/tmp/smoke013p5_uvicorn.log`
  вне репозитория без секретов.
- Не проверялось: параллельный запуск двух работающих процессов backend через `lifespan` (только `run_seeding()`),
  откат на живой БД при ошибке записи (только unit с фейковой сессией).
- Риски: `upsert_many` общий и пока используется только воркспейсами; для таблиц с другими уникальными индексами
  (кроме `id`) конфликт по ним не обрабатывается — вне scope. Блокеров нет. Handoff: router → независимый quality_gate;
  без коммита, архива и релиза.

## Quality_gate
### Проход 1 — 2026-12-22
- **Решение: PASS.** Дефектов, блокирующих 013, нет. Отчёты исполнителей доказательством не
  считались: всё ниже — собственные прогоны gate (2026-12-22, 13:26–13:37 МСК).
- **Прочитано:** `AGENTS.md`, `.agents/skills/project-pipeline/SKILL.md` (Backend, описания Pydantic,
  Quality_gate), `agents/quality_gate.md`, `.agents/skills/{frontend,smoke,versioning}/SKILL.md`,
  `docs/instructions/{backend,frontend,smoke}.md`, задача, brief целиком, change `013-calendar`
  (proposal, design, tasks, specs).
- **Baseline:** HEAD `808b8bd`; `sha256sum Makefile services/backend/Makefile` (0) — `90a58342…2615`,
  `e5ad6642…e594`, совпадают с эталоном до и после проверок; `git diff --numstat .gitignore` — `2 0`
  (пустая строка и `temp/`, как до задачи); нет изменений в `openspec/specs/**`, `.docker-compose/**`,
  Dockerfile, `uv.lock`, `docs/tasks/**` (`docs/tasks/013_calendar.md` untracked, mtime 09:50 — до
  planner); все пути `git status --porcelain -uall` — в write scope planner (проход 3) + расширение
  router на `StudentsScreen.test.tsx`; файлы change, кроме `tasks.md`, изменены до старта backend.
- **Backend (из `services/backend`):** `make format` — 0 («164 files left unchanged»; снимок
  `git diff` + sha256 untracked до/после — идентичен); `make lint` — 0 (mypy 164 файла, flake8 чисто);
  `make test` — 0, **547 passed**, coverage всего `src` **99.38%** (`--cov=src --cov-fail-under=90`,
  `omit` нет; `conftest.py`: `clear=True`, `.env` не читается, сеть запрещена, `SEEDING_ENABLED=false`);
  `uv run basedpyright` — 0 (0 errors, 0 warnings).
- **Архитектура backend (ручная проверка + `rg`):** бизнес-логика только в `CalendarWorkspaceService`/
  `CalendarEventService`; защита основного — сравнение UUID из пути до чтения БД (`rename`/`delete`);
  DTO по ресурсам (`calendar_workspaces.py`, `calendar_events.py`), без вложенных карточек; 5 фабрик
  сервисов собирают только нужные операции репозитории, фасадов нет; протоколы `*_protocol.py`/
  `…Protocol`, сервисы `*_service.py`/`…Service`, репозитории `*_repository.py`; SQL только в
  репозиториях; в сервисах нет `.session`/`.commit()`/`repositories`; снаружи пакетов нет
  `from core.services.<m>`/`from models.<m>` (в `src`); только GET/POST/DELETE, пути по UUID; модульных
  `Annotated`-алиасов нет; все фабрики — `Depends(get_session, scope="function")`; `String(100)`, без
  `Text`/`CheckConstraint`; `AsyncGenerator`; в backend compose нет `environment:`. Entity/схемы —
  русские docstring и `Field(default=..., description=...)` у каждого поля. Миграция `20261222_0006` —
  только схема. Сидирование: `seeds/*.json` с явным UUID, `run_seeding` — одна сессия и
  `session.begin()`, `pg_advisory_xact_lock(…_014)`, upsert `ON CONFLICT (id) DO UPDATE … WHERE`
  (идемпотентно, восстанавливает удалённый); `SEEDING_ENABLED` в `settings.py` и `.env.example`.
- **OpenAPI/ошибки (in-process, изолированное окружение, `DEBUG=true`):** 8 маршрутов calendar —
  ответы только `200/400/401/404/500`, `422` нет ни в одном пути; схема 400 — `{"detail": string}`;
  описания всех свойств `Calendar*` заполнены; исключение сервиса → `500 {"detail":"На сервере
  произошла ошибка"}` без traceback; невалидные тело/UUID → `400` строкой. Exit 0.
- **Frontend (из `services/frontend`):** `npm run lint` — 0; `npm run typecheck` — 0; `npm test` ×6
  подряд — 0 каждый (43 файла, 317 passed); `npm run build` — 0 (`/schedule` статический).
  Слои: в фиче ровно `app/hooks/services/ui`, импорта других фич нет (`rg "@/features/"` вне `src/app` —
  пусто), HTTP только через `apiFetch` в `services` с Zod (`safeParse`, `satisfies z.ZodType`), `types`
  без исполняемого кода, без хардкода адреса API. FullCalendar: `@fullcalendar/react` 7.2.0,
  транзитивно `@fullcalendar/core` 7.2.0 и `@full-ui/headless-calendar` 7.2.0, плагины из подпутей
  `@fullcalendar/react/*`; пакетов v6 нет; `npm ls` — 0. Вне scope ничего не появилось (`hiddenDays`,
  цвета, повторы, мультивыбор — нет; тест прямо проверяет отсутствие `hiddenDays`).
- **Соответствие задаче/spec:** меню «Проекты» → «Расписание» → «Ученики», выделение по `/schedule*`;
  слева селектор + «Добавить воркспейс», справа `WeekSwitcher`; кнопки «Изменить»/«Удалить» (красная)
  у всех пунктов, кроме `is_main`, не выбирают пункт; `firstDay=1`, 7 дней, без «весь день»;
  ось `computeTimeAxisBounds` 09–18 с расширением; «+» под названием дня (`flex-direction: column`)
  открывает окно ученик/группа + время с датой колонки; DnD/resize в пределах дня с откатом;
  ПКМ → `modal.confirm`; документ не прокручивается.
- **Помеченные исполнителем решения — приняты:** (1) снятие `aria-hidden` в `dayHeaderDidMount` —
  нужно, чтобы кнопка «+» с подсказкой была доступна, spec не нарушает (риск — опора на разметку
  FullCalendar 7, уже записан); (2) экран ошибки с «Повторить» при незагрузившихся учениках/группах —
  расширение требования «Ошибки загрузки расписания», не противоречит spec и предотвращает ложные
  «Ученик удалён»; (3) удаление `workspace` из адреса для основного — основной и так выбирается без
  параметра, сценарии «Открытие экрана»/«Перезагрузка страницы» выполняются, поведение описано в
  `docs/instructions/frontend.md` и CHANGELOG. `StudentsScreen.test.tsx`: добавлено только ожидание
  снятия `.ant-spin-spinning` в `waitTreeLoaded`; проверки, `retry`/`skip`, таймауты не менялись —
  проверки не ослаблены. Перенос `formatStudentName` с тестами в `src/lib/studentName.test.ts` — без
  потери покрытия.
- **Контейнеры (из корня):** `make be-build` — 0, `make be-migrate` — 0 (голова `20261222_0006`),
  `make be` — 0, `make fe-build` — 0, `make fe` — 0. Исходники `src` в backend-контейнере совпадают с
  деревом (sha256 `*.py`/`*.json`).
- **Smoke (13:31–13:34 МСК; адреса: `docker compose … port backend-service 8000` → `127.0.0.1:8400`,
  `… port frontend-service 3400` → `127.0.0.1:3400`; вход `POST /auth/login` dev-паролем из
  `scripts/test-e2e.sh`, cookie только в переменной команды, не выводилась):** `/health` → 200
  `{"status":"ok"}`; frontend `/schedule`, `/` → 200; без cookie `GET /calendar-workspaces` → 401;
  список → 200 (только «Основной», `is_main: true`); переименование основного тем же и другим именем →
  400 «Основной воркспейс нельзя переименовать»; удаление основного → 400 «Основной воркспейс нельзя
  удалить»; «основной» → 400 дубликат; «   » → 400; невалидное тело → 400; `PUT`/`PATCH` → 400;
  `DELETE /calendar-events/not-a-uuid` → 400; время без пояса → 400; интервал 43 суток → 400; неизвестный
  воркспейс → 404; неизвестное занятие → 404; `/non-existent` → 404; `"422"` в `/openapi.json` — 0.
  Позитив: создание « QG013 Smoke » → 200 (обрезано), смена регистра → 200, дубликат → 400; занятие
  `10:00+03:00–11:00+03:00` → 200 (`07:00Z–08:00Z`); без участника/оба/`ends<=starts`/>24 ч → 400;
  неделя → 200; перенос → 200; удаление занятия → 200, повтор → 404, перенос удалённого → 404; удаление
  воркспейса → 200 (занятие удалено каскадом: его перенос → 404), повтор → 404, переименование и создание
  занятия в удалённом → 404/404. БД: `alembic_version` = `20261222_0006`; `docker restart` backend → 200,
  ровно 1 строка `0c0a1e4d-…-000000000001` «Основной», `updated_at` не изменился; ручное мягкое удаление
  основного → рестарт → `is_deleted = false`, `deleted_at = NULL`, 1 активная строка. Тестовые строки gate
  (2 занятия, воркспейс, ученик QG013) удалены физически по своим UUID (транзакция, exit 0); активен только
  «Основной», активных занятий и учеников E2E/QG013 нет.
- **E2E (`npm run test:e2e`, chromium, против пересобранных контейнеров):** `schedule.spec.ts` (оба
  теста: сценарий 5.7 и прокрутка 5.6) — **passed во всех 5 прогонах**; весь набор — exit 0, 1, 0, 1, 1:
  падал только существующий `smoke.spec.ts:340` «отключённая защита: … редирект /login → /» (ожидание
  `/`, остаётся `/login`, тайм-аут 5 с); изолированно `-g "отключённая защита"` ×4 — 0, 1, 1, 1 (без
  запуска расписания), `e2e/smoke.spec.ts` целиком — 0. `smoke.spec.ts`, `features/auth` и `/login`
  в 013 не менялись — нестабильность не относится к 013 (см. замечания).
- **OpenSpec/документация:** `openspec validate 013-calendar --strict` — 0; tasks 1.1–6.1 отмечены;
  CHANGELOG — только «Не выпущено», версии `package.json`/`pyproject.toml` без bump; README — строка
  стека и ссылки на `#расписание-013_calendar` обеих инструкций (заголовки существуют); новых ссылок в
  инструкциях нет; вложенных README нет; frontend skill — только строка стека. Секретов в diff/brief нет
  (`rg` по cookie/хешам/DSN/токенам — только существующие тестовые заглушки и комментарий `.env.example`).
- **Замечания (не дефекты 013, решение — router):**
  1. Нестабильный существующий e2e `services/frontend/e2e/smoke.spec.ts:340` «отключённая защита»:
     наблюдаемое — падает в 3 из 5 полных и 3 из 4 изолированных прогонов; ожидаемое — стабильный exit 0
     `npm run test:e2e`; серьёзность — низкая для 013 (вне scope, код не менялся); владелец — router
     (отдельная задача на стабилизацию, backend).
  2. В dev-БД остались мягко удалённые строки прогонов исполнителей («SMOKE 013», «E2E dbg/расписание …»,
     19 воркспейсов, все `is_deleted = true`) — неактивны, на UI/API не влияют; для сведения.
- **Временные файлы gate:** `/tmp/qg013/` (логи, без секретов, вне репозитория).
- Архивация/коммит/релиз не выполнялись.

### Проход 2 — 2026-12-22
- **PASS** по D13, `calendar-ui`, 7.1–7.6. Независимо сверены реализация, тесты и документация.
  Дефектов для возврата нет. Передача router без архивации, коммита и релиза.
- `WorkspaceSelect`: последний пункт без действий, отмена сохраняет выбор и URL, служебное
  значение не уходит в API. `ScheduleScreen.test.tsx` (Vitest/MSW) проверяет также 400 и
  выбор нового UUID после успеха. В E2E воркспейс создаётся через API, не через селектор.
- `WeekCalendar` и `schedule.css`: `schedule.spec.ts` в Chromium измеряет положение «+»
  у правого края на уровне даты и открывает все семь дат; проверены прокрутка, DnD и resize.
  ПКМ в `ScheduleScreen`: один пункт, подтверждения до выбора нет, закрытие и отмена без
  удаления, после подтверждения один DELETE по ID занятия (MSW и живой E2E).
- `CalendarEventFormModal`: один поиск Г:/У:, смена типа при одинаковом UUID оставляет
  второй ID пустым (`null`), подписи календаря прежние. MSW проверяет 10:15 → 11:15,
  смену начала на 12:30 → 13:30 и отправку ручного 13:10; 23:30 → 00:30 без запроса,
  исправление на 23:55 в тот же день. В Chromium проверены подстановка и ручная правка.
- `services/frontend`: `npm run lint`, `npm run typecheck`, `npm run test` (320/320,
  43 файла), `npm run build` — каждый exit 0. Из корня `make fe-build && make fe` — 0;
  `docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400`
  — 0 (`0.0.0.0:3400`); `curl -fsS -o /dev/null -w '%{http_code}' http://127.0.0.1:3400/schedule`
  — 0 (200). Во frontend `npm run test:e2e -- schedule.spec.ts` — 0 (2/2).
- Во временной копии backend без `.env`, чтобы автоформатирование не затронуло исходники:
  `make format` — 0 (164 без изменений), `make lint` — 0, `make test` — 0 (547, покрытие
  `src` 99,38%, сеть отключена). `uv run basedpyright` в копии — 3 (нет локальной `.venv`),
  повтор в `services/backend` — 0, ошибок и предупреждений нет. `curl` `/openapi.json` на
  `:8400` с проверкой через `python3` — 0: 8 операций, 200, только строковый `detail`
  для 400/404/500, без 422. Изменений API в этом проходе нет.
- `openspec validate 013-calendar --strict`, `git diff --check` — 0. README, ссылки,
  инструкция frontend и «Не выпущено» соответствуют UI. HEAD `808b8bd`, `git status
  --porcelain=v1 -uall` — 112 путей (104 + 8 отдельных файлов 014). SHA256 обоих Makefile,
  `.gitignore`, задачи и backend `.env` сохранены; сводный SHA256 531 файла вне scope
  без 014 совпал с Backend (`7c1d60db7b06d6ed…`). Единственная правка gate — эта запись.

### Проход 3 — 2026-12-22
- **PASS** по D3, `specs/calendar-backend/spec.md`, задачам 8.1–8.4 и обоим запросам пользователя
  (перенос общего `upsert_many` в `AbstractRepository` без `UpsertRepositoryProtocol` и упрощение
  сидирования до инфраструктурной утилиты вне `core`). Дефектов нет. Передача router без архивации,
  коммита, тега и релиза.
- **Слои, ядро и upsert:** `UpsertRepositoryProtocol`, `SeedingLockRepositoryProtocol` и
  `seeds/calendar_workspaces.py` удалены; в `src/core/` нет импортов/упоминаний `seeds`,
  `utils.seeding` и `upsert`; `BaseRepositoryProtocol`, `CalendarWorkspaceRepositoryProtocol` и
  `FakeCalendarWorkspaceRepository` не содержат методов сидирования; защита основного воркспейса
  по UUID остаётся в `CalendarWorkspaceService`. Весь SQL находится в `src/repositories/`
  (`AbstractRepository.upsert_many` без переопределения в наследниках и функция
  `acquire_seeding_lock(session)` с ключом `7_310_014_216_513_020_014`, отличным от `…_013`).
  `AbstractRepository.upsert_many` игнорирует пустой пакет без запроса, строит пакетный
  `INSERT … ON CONFLICT (id) DO UPDATE` по полям сущности и колонкам таблицы, не обновляет `id` и
  `created_at`, сравнивает данные через `IS DISTINCT FROM` (с учётом `NULL`), не трогает
  `updated_at` без изменений, восстанавливает мягко удалённые строки (`is_deleted = false`,
  `deleted_at = NULL`), а без изменяемых колонок и soft delete использует `ON CONFLICT (id) DO NOTHING`.
- **Сидирование, тесты и документация:** `utils/seeding.py` вне ядра без реестра и классов описания
  открывает одну сессию `SessionFactory` и одну транзакцию `session.begin()`, берёт
  `acquire_seeding_lock` до чтения и записи, проверяет явный строковый UUID в JSON и совпадение с
  `entity.id`, при любой ошибке откатывает транзакцию и прерывает старт в `lifespan`
  (`SEEDING_ENABLED=true` по умолчанию, `false` отключает запуск). В `src/seeds/` только
  `calendar_workspaces.json` и пустой `__init__.py`. Тесты не ослаблены (554 вместо 547 в проходе 2,
  без `skip`/`xfail`/`omit`, покрытие изменённых модулей — 100%). `docs/instructions/backend.md`,
  «Не выпущено» `docs/CHANGELOG.md` и отметки 8.1–8.4 в `tasks.md` соответствуют реализации.
- **Команды и коды выхода (`services/backend`, собственные прогоны):**
  - снимок `git status` + `git diff` + SHA256 untracked до и после `make format` совпал
    (`790fccc65d3b16e5…`, exit 0); `make format` — 0 (`161 files left unchanged`);
  - `make lint` (`uv run mypy src tests` — 161 файл, `uv run flake8 src tests`) — 0;
  - `make test` — 0 (554 passed, покрытие всего `src` 99,38% при пороге 90%, сеть и `.env` отключены);
  - `uv run basedpyright` — 0 (0 errors, 0 warnings);
  - из корня: `openspec validate 013-calendar --strict` — 0; `git diff --check` — 0.
- **Независимый консольный smoke на изолированной БД (2026-12-22, без скриптов):** контейнер
  `postgres:17` `teachloom-qg-smoke-013-p3` (`127.0.0.1:32769`, вне `teachloom_network`), команды
  из `/tmp` без чтения `services/backend/.env` и без обращения к `teachloom-db`:
  - `pg_isready` — 0; `alembic -c .../src/alembic.ini upgrade head` — 0 (`20261222_0006`,
    `calendar_workspaces` = 0 строк);
  - первый `run_seeding()` — 0 (1 строка `0c0a1e4d-2026-4c13-8013-000000000001` «Основной»,
    `xmin=741`); повторный `run_seeding()` — 0 (`xmin`, `created_at`, `updated_at` не изменились);
    4 параллельных процесса `run_seeding()` — `0,0,0,0` (1 строка, `xmin` и `updated_at` прежние);
  - вставка сторонней строки (`11111111-…`, «Сторонний», `updated_at = NULL`) + `run_seeding()` — 0
    (`xmin` и `updated_at` обеих строк не изменились); ручной `is_deleted = true` основного +
    `run_seeding()` — 0 (`is_deleted = false`, `deleted_at = NULL`, `created_at` сохранён,
    `updated_at` обновлён); ручное переименование основного + `run_seeding()` — 0 (возвращено
    «Основной», `created_at` сохранён, `updated_at` обновлён, сторонняя строка не затронута);
  - после ручного мягкого удаления основного старт `uvicorn main:app` (`127.0.0.1:49213`) с
    `SEEDING_ENABLED=false` — `GET /health` → HTTP 200 `{"status":"ok"}`,
    `GET /calendar-workspaces` → HTTP 200 (только «Сторонний»);
  - параллельный старт двух процессов `uvicorn main:app` (`127.0.0.1:49213`, `127.0.0.1:56971`) с
    `SEEDING_ENABLED=true` — `GET /health` на обоих → HTTP 200, `GET /calendar-workspaces` → HTTP 200
    (`[{"id":"0c0a1e4d-2026-4c13-8013-000000000001","name":"Основной","is_main":true},{"id":"11111111-1111-4111-8111-111111111111","name":"Сторонний","is_main":false}]`),
    `POST` и `DELETE` основного → HTTP 400 со строковым `detail`, `DELETE` неизвестного UUID →
    HTTP 404 `{"detail":"Воркспейс не найден"}`, `GET /openapi.json` → HTTP 200 (8 операций
    расписания, `422` отсутствует, exit 0);
  - `alembic downgrade 20261221_0005` — 0; старт приложения с `SEEDING_ENABLED=true` без таблицы
    `calendar_workspaces` — exit 1 (прерван до приёма запросов); `docker stop teachloom-qg-smoke-013-p3`
    (`--rm`) — 0, пользовательские контейнеры не затронуты.
- **Scope и baseline:** HEAD `808b8bd`, `git status --porcelain=v1 -uall` — 110 путей (включая 8
  нетронутых файлов `014`). SHA256 `Makefile` (`90a58342…2615`), `services/backend/Makefile`
  (`e5ad6642…e594`), `.gitignore` (`3a050bb3…d212`), `docs/tasks/013_calendar.md` (`c4588f1d…7bd9`),
  `services/backend/.env` (`ef7736c0…2519`) и файлов `014` неизменны. Продукт не менялся;
  единственная правка gate — эта запись.
