# Бриф: 014_calendar_templates

## Общий контекст — владелец router
- Задача: `docs/tasks/014_calendar_templates.md`; change: `014-calendar-templates`.
- Статус: пользователь дал команду «Приступай к реализации» после завершения 013. Запущен автономный проход `router → planner → backend → quality_gate` до `PASS` (без архивации change, sync main specs, bump версии, git commit/tag).
- Согласованные границы: общие пустые шаблоны расписания (1..N недель), 5 операций с неделями (добавить пустую, дублировать с занятиями, очистить, удалить кроме последней, поменять местами), относительные занятия без календарных дат и CRM, отдельный экран `/schedule/templates` по кнопке из расписания без нового пункта основного меню с возвратом контекста (`workspace`, `week`), циклическое применение только к полностью пустым неделям выбранного воркспейса без истории применений, связей с источником, синхронизации и отката.
- Запреты: не трогать и не откатывать исходный dirty diff `.gitignore`; не менять `Makefile`, `services/backend/Makefile`, защищённые `.env`, generated `openspec-*` skills и `openspec/specs/**`; не выполнять `git commit`, `git tag`, архивацию change или релиз.
- Актуальный baseline перед реализацией (22.12.2026, после завершения и архивации 013):
```text
HEAD: 0c5051824fb4f80c0341dcdab455436205bbae87 (0c50518 Record 013 completion)
90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615  Makefile
e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594  services/backend/Makefile
4dcda909996d71c8f7e3b202ce2206e1a1f482b8f9c0e2a5976f72aba6af2850  .docker-compose/.env
ef7736c0449a3ec599f0a268578d48917349816f484d96fec8ef7d8e7bd72519  services/backend/.env
 M .gitignore
?? docs/briefs/014_calendar_templates.md
?? docs/tasks/014_calendar_templates.md
?? openspec/changes/014-calendar-templates/.openspec.yaml
?? openspec/changes/014-calendar-templates/design.md
?? openspec/changes/014-calendar-templates/proposal.md
?? openspec/changes/014-calendar-templates/specs/calendar-templates-backend/spec.md
?? openspec/changes/014-calendar-templates/specs/calendar-templates-ui/spec.md
?? openspec/changes/014-calendar-templates/tasks.md
```
- Окружение (проверено `docker ps` 22.12.2026): `teachloom-frontend-service` (`:3400->3400`), `teachloom-backend-service` (`:8400->8000`, healthy), `teachloom-presentations-nginx` (`:8480->80`), `teachloom-db` (`:5473->5432`).
- Локальный снимок 22.12.2026: HEAD, `sha256sum`, `git status --porcelain=v1 -uall` (до создания 014):
```text
808b8bd5c000f7dcbc8b22741b21fe1d169b7763
90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615  Makefile
e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594  services/backend/Makefile
4dcda909996d71c8f7e3b202ce2206e1a1f482b8f9c0e2a5976f72aba6af2850  .docker-compose/.env
ef7736c0449a3ec599f0a268578d48917349816f484d96fec8ef7d8e7bd72519  services/backend/.env
 M .agents/skills/frontend/SKILL.md
 M .gitignore
 M README.md
 M docs/CHANGELOG.md
 M docs/instructions/backend.md
 M docs/instructions/frontend.md
 M services/backend/.env.example
 M services/backend/pyproject.toml
 M services/backend/src/core/entities/__init__.py
 M services/backend/src/core/protocols/repositories/__init__.py
 M services/backend/src/core/schemas/api/__init__.py
 M services/backend/src/core/services/__init__.py
 M services/backend/src/depends/repositories.py
 M services/backend/src/depends/services.py
 M services/backend/src/main.py
 M services/backend/src/models/__init__.py
 M services/backend/src/repositories/__init__.py
 M services/backend/src/settings.py
 M services/backend/tests/api/test_errors.py
 M services/backend/tests/conftest.py
 M services/backend/tests/unit/test_student_storage.py
 M services/frontend/package-lock.json
 M services/frontend/package.json
 M services/frontend/src/app/MainScreenLayout.test.tsx
 M services/frontend/src/app/MainScreenLayout.tsx
 M services/frontend/src/features/students/services/students.test.ts
 M services/frontend/src/features/students/services/students.ts
 M services/frontend/src/features/students/ui/GroupMembersEditor.tsx
 M services/frontend/src/features/students/ui/StudentFormModal.tsx
 M services/frontend/src/features/students/ui/StudentsScreen.test.tsx
 M services/frontend/src/features/students/ui/StudentsTable.tsx
?? docs/briefs/013_calendar.md
?? docs/tasks/013_calendar.md
?? openspec/changes/013-calendar/.openspec.yaml
?? openspec/changes/013-calendar/design.md
?? openspec/changes/013-calendar/proposal.md
?? openspec/changes/013-calendar/specs/calendar-backend/spec.md
?? openspec/changes/013-calendar/specs/calendar-ui/spec.md
?? openspec/changes/013-calendar/specs/frontend-navigation/spec.md
?? openspec/changes/013-calendar/tasks.md
?? services/backend/src/api/calendar_events.py
?? services/backend/src/api/calendar_workspaces.py
?? services/backend/src/core/entities/calendar_event.py
?? services/backend/src/core/entities/calendar_workspace.py
?? services/backend/src/core/protocols/repositories/calendar_event_repository_protocol.py
?? services/backend/src/core/protocols/repositories/calendar_workspace_repository_protocol.py
?? services/backend/src/core/protocols/repositories/seeding_lock_repository_protocol.py
?? services/backend/src/core/protocols/repositories/upsert_repository_protocol.py
?? services/backend/src/core/schemas/api/calendar_events.py
?? services/backend/src/core/schemas/api/calendar_workspaces.py
?? services/backend/src/core/services/calendar_event_service.py
?? services/backend/src/core/services/calendar_workspace_service.py
?? services/backend/src/migration/versions/20261222_0006_calendar.py
?? services/backend/src/models/calendar_events.py
?? services/backend/src/models/calendar_workspaces.py
?? services/backend/src/repositories/calendar_event_repository.py
?? services/backend/src/repositories/calendar_workspace_repository.py
?? services/backend/src/repositories/seeding_lock_repository.py
?? services/backend/src/seeds/__init__.py
?? services/backend/src/seeds/calendar_workspaces.json
?? services/backend/src/seeds/calendar_workspaces.py
?? services/backend/src/utils/seeding.py
?? services/backend/tests/api/test_calendar_events.py
?? services/backend/tests/api/test_calendar_workspaces.py
?? services/backend/tests/calendar_fakes.py
?? services/backend/tests/unit/test_calendar_event_service.py
?? services/backend/tests/unit/test_calendar_repositories.py
?? services/backend/tests/unit/test_calendar_schemas.py
?? services/backend/tests/unit/test_calendar_storage.py
?? services/backend/tests/unit/test_calendar_workspace_service.py
?? services/backend/tests/unit/test_seeding.py
?? services/frontend/e2e/schedule.spec.ts
?? services/frontend/src/app/schedule/page.tsx
?? services/frontend/src/features/schedule/app/page.tsx
?? services/frontend/src/features/schedule/hooks/scheduleHooks.test.tsx
?? services/frontend/src/features/schedule/hooks/useCalendarWorkspaces.ts
?? services/frontend/src/features/schedule/hooks/useEventEditor.ts
?? services/frontend/src/features/schedule/hooks/useEventInteractions.ts
?? services/frontend/src/features/schedule/hooks/useScheduleParticipants.ts
?? services/frontend/src/features/schedule/hooks/useScheduleUrlState.ts
?? services/frontend/src/features/schedule/hooks/useWeekEvents.ts
?? services/frontend/src/features/schedule/hooks/useWorkspaceEditor.ts
?? services/frontend/src/features/schedule/services/calendarEvents.test.ts
?? services/frontend/src/features/schedule/services/calendarEvents.ts
?? services/frontend/src/features/schedule/services/calendarWorkspaces.test.ts
?? services/frontend/src/features/schedule/services/calendarWorkspaces.ts
?? services/frontend/src/features/schedule/services/participants.test.ts
?? services/frontend/src/features/schedule/services/participants.ts
?? services/frontend/src/features/schedule/services/scheduleWeek.test.ts
?? services/frontend/src/features/schedule/services/scheduleWeek.ts
?? services/frontend/src/features/schedule/ui/CalendarEventFormModal.tsx
?? services/frontend/src/features/schedule/ui/ScheduleScreen.test.tsx
?? services/frontend/src/features/schedule/ui/ScheduleScreen.tsx
?? services/frontend/src/features/schedule/ui/WeekCalendar.test.tsx
?? services/frontend/src/features/schedule/ui/WeekCalendar.tsx
?? services/frontend/src/features/schedule/ui/WeekSwitcher.tsx
?? services/frontend/src/features/schedule/ui/WorkspaceFormModal.tsx
?? services/frontend/src/features/schedule/ui/WorkspaceSelect.tsx
?? services/frontend/src/features/schedule/ui/schedule.css
?? services/frontend/src/lib/studentName.test.ts
?? services/frontend/src/lib/studentName.ts
?? services/frontend/src/types/api/calendarEvents.ts
?? services/frontend/src/types/api/calendarWorkspaces.ts
?? services/frontend/src/types/ui/schedule.ts
```

## Router
### Проход 1 — 22.12.2026
- Снимок исходной базы получен (exit 0). Planner: только постановка 014, change 014 и секция Planner; проверка — строгая валидация change.
- Общие пустые шаблоны, операции с неделями, независимые занятия без истории применений и синхронизации. Отдельный экран по кнопке.
- После планирования остановка по просьбе пользователя. До реализации дождаться завершения 013 и отдельного указания.

### Проход 2 — 22.12.2026
- Получена команда пользователя «Приступай к реализации». Задача 013 завершена и заархивирована (`HEAD 0c50518`), контрольные суммы обоих `Makefile` и двух `.env` неизменны, чужой dirty diff — только `M .gitignore` (сохранить).
- Маршрут DAG: `router → planner (проход 2: сверка с итоговым 013 и фиксация контрактов/маршрутов по задаче 1.1) → backend → quality_gate`.
- Делегировано `planner`: write scope — `docs/tasks/014_calendar_templates.md`, `openspec/changes/014-calendar-templates/**`, секция `## Planner` в `docs/briefs/014_calendar_templates.md`. Требуется сверить D1–D4 и дельты со сданным кодом и main specs 013 (`openspec/specs/calendar-backend/spec.md`, `openspec/specs/calendar-ui/spec.md`), зафиксировать точные HTTP-маршруты (только `GET`/`POST`/`DELETE`, UUID в путях), DTO, владельцев сервисов, граф DI и сериализацию блокировок, отметить `1.1` при выполнении, пройти `openspec validate 014-calendar-templates --strict` и передать handoff для `backend`.

### Проход 3 — 22.12.2026
- Получен отчёт planner (Проход 2): `openspec validate 014-calendar-templates --strict` и `openspec status` — exit 0 по его словам, задача 1.1 отмечена, handoff для backend записан в секции Planner. Открытых вопросов нет.
- Проверка router перед передачей: HEAD `0c50518`, sha256 обоих `Makefile` и двух `.env` совпадают с базой, в `git status` только чужой `M .gitignore` и артефакты 014.
- Делегировано `backend` (Проход 1) с write scope и критериями из `## Planner → Проход 2 → Handoff для backend` без сокращений. Следующий шаг после handoff backend — независимый `quality_gate`.

### Проход 4 — 22.12.2026
- Backend-агент прохода 1 завершился ошибкой исполнения (переполнение контекста модели) без отчёта: секция `## Backend` пуста, чекбоксы 2.1–5.1 не отмечены. Наблюдение router (17:27 MSK): HEAD `0c50518`, sha256 обоих `Makefile` и двух `.env` неизменны; в рабочем дереве незавершённые backend-правки 014 (миграция 0007, модели, сущности, протоколы, репозитории, сервисы, DTO, маршруты, DI, тесты, правки 013 для блокировки переноса). Frontend и документация не начаты. Результат правок не проверялся router и не считается готовым.
- Продолжение backend разбито на два последовательных прохода с одним владельцем секции `## Backend`: проход 1a — доводка и проверки backend-части (задачи 2.1–3.3, backend-часть 5.1, smoke API); проход 1b — frontend и документация (4.1–4.4, остаток 5.1). Параллельный запуск не используется: общие контейнеры, brief и документация.

### Проход 5 — 22.12.2026
- Получен отчёт backend 1a (сообщение исполнителя, не проверка router): `make format/lint/test` и `basedpyright` — exit 0, 695 тестов, coverage 99,50%, миграция 0007 применена, smoke API пройден, отмечены 2.1–3.3. Наблюдение router (17:40 MSK): HEAD `0c50518`, sha256 обоих `Makefile` и двух `.env` неизменны, чекбоксы 1.1–3.3 отмечены, frontend/README/CHANGELOG/.agents не тронуты.
- Расхождение требований: в design D3 `CALENDAR_TEMPLATES_LOCK_KEY = 7_310_014_216_513_020_014` совпадает с `SEEDING_LOCK_KEY` из `seeding_lock_repository.py`; в коде `…020_015`. Владелец — planner (проход 3): исправить design, write scope — только `openspec/changes/014-calendar-templates/**` и секция `## Planner`.
- Параллельно делегирован backend проход 1b: frontend 4.1–4.4, документация и остаток 5.1. Области записи planner и backend 1b не пересекаются, общие проверки planner не запускает (только `openspec validate`). После обоих — независимый quality_gate.

### Проход 6 — 22.12.2026
- Planner проход 3: ключ `CALENDAR_TEMPLATES_LOCK_KEY` в design исправлен на `…020_015`, `openspec validate --strict` — exit 0 (сообщение исполнителя; значение в design сверено router через `rg`).
- Backend проход 1b завершился ошибкой исполнения (переполнение контекста) без отчёта. Наблюдение router (18:22 MSK): созданы frontend-файлы 014 (маршрут, экран, хуки, сервисы, типы, Vitest, `e2e/scheduleTemplates.spec.ts`), изменены `README.md`, `docs/CHANGELOG.md`, `docs/instructions/frontend.md`, `.agents/skills/frontend/SKILL.md`; процессов проверок нет, чекбоксы 4.1–5.1 не отмечены, отчёта в `## Backend` нет. HEAD `0c50518`, sha256 обоих `Makefile` и двух `.env` неизменны. Результат не проверен.
- Остаток разбит на последовательные узкие проходы backend: 1c — статические проверки frontend (`lint`, `typecheck`, `test`, `build`) с исправлениями и сверкой документации; 1d — пересборка контейнера, E2E, контрольный backend `make lint && make test`, чекбоксы 4.1–5.1 и итоговый отчёт. Затем quality_gate.

### Проход 7 — 22.12.2026
- Получены отчёты backend 1c и 1d (сообщения исполнителя): frontend `lint/typecheck/test(351)/build` — exit 0, `make fe-build && make fe` — exit 0, E2E `schedule.spec.ts` и `scheduleTemplates.spec.ts` — 3 passed, backend `make lint/test` (695, 99,50%) и `basedpyright` — exit 0, отмечены 4.1–5.1.
- Наблюдение router (18:36 MSK): HEAD `0c50518`, sha256 обоих `Makefile` и двух `.env` неизменны, `.gitignore` — исходная пользовательская правка (`temp/`), все чекбоксы 1.1–5.1 отмечены, 103 строки в `git status`. Риск 1d о ключе блокировки устарел: design D3 уже содержит `…020_015` (planner проход 3), совпадает с кодом.
- Делегировано quality_gate (проход 1): независимая проверка без правки продукта, write scope — только секция `## Quality_gate`.

### Проход 8 — 22.12.2026
- Получено решение quality_gate (проход 1): **PASS**, дефектов нет; мелкие замечания (устаревший ключ в записи planner прохода 2, текстовая проверка отсутствия импорта/копирования в Vitest, накопление мягко удалённых тестовых воркспейсов, не запускались `alembic downgrade` на живой БД и `make test-infra`) на решение не влияют.
- Наблюдение router (18:45 MSK): HEAD `0c50518`, sha256 обоих `Makefile` и двух `.env` неизменны, 103 строки в `git status`, `.gitignore` — исходная правка пользователя.
- Автономный проход DAG завершён на PASS. Архивация change, sync main specs, commit, tag и релиз не выполнялись — только по отдельной команде пользователя.

### Проход 9 — 22.12.2026 (завершение по команде)
- Команда пользователя: «Синхронизируй, архивируй, коммить. Пуш в main, без релиза и версионирования. Только изменения в changelog». Основание — PASS quality_gate (проход 1), открытых замечаний нет.
- Sync по `openspec-sync-specs`: созданы `openspec/specs/calendar-templates-backend/spec.md` и `openspec/specs/calendar-templates-ui/spec.md` из ADDED-дельт; в дельтах не было `## Purpose`, поэтому Purpose написан по описанию capabilities из proposal (без TBD). В `calendar-backend` применён MODIFIED «Изменение времени занятия» (блокировка записи расписания, сценарий переноса во время применения), в `calendar-ui` добавлено «Переход к шаблонам». Текст требований сверен с дельтами через `diff` (совпадает). `openspec validate --specs --strict` — exit 0 (29/29).
- Архив по `openspec-archive-change`: задачи 13/13, артефакты 4/4; change перенесён в `openspec/changes/archive/2026-12-22-014-calendar-templates/`, активных change нет, `openspec validate --all --strict` — exit 0.
- Версионирование: запись 014 остаётся в «Не выпущено» `docs/CHANGELOG.md`; bump версии, release commit и tag не выполнялись.
- В коммит не включена исходная пользовательская правка ` M .gitignore` (`temp/`). Push в `origin/main` включает и ранее неотправленные коммиты 013 (`41ee45b`, `0c50518`).
- `git diff --cached --check` → exit 0. Коммит задачи `8f20023` в `main` (106 файлов); тег не создавался, `git push origin main` — по команде пользователя.

## Planner

### Проход 1 — 22.12.2026
- Только планирование по запросу пользователя. HEAD `808b8bd`, рабочее дерево с незавершённым 013; сверены `CalendarEvent`, сервис и репозиторий занятий, `MainScreenLayout`, `useScheduleUrlState`, редактор и дельты 013. Снимок router — исходный ориентир, sha256 обоих Makefile и двух защищённых `.env` совпали до и после.
- Через `apply_patch` созданы `docs/tasks/014_calendar_templates.md` и `openspec/changes/014-calendar-templates/` (`.openspec.yaml`, `proposal.md`, `design.md`, `specs/calendar-templates-backend/spec.md`, `specs/calendar-templates-ui/spec.md`, `tasks.md`). Метаданные схемы внесены патчем вместо пишущего `openspec new change` по ограничению пользователя. В brief изменена только эта секция.
- Согласовано: общие пустые шаблоны, пять операций с неделями, независимые относительные занятия без CRM, общий календарь на отдельном экране с возвратом. Заполненные недели защищены целиком. Нет импорта, копирования шаблонов, истории, связи с источником, синхронизации и отката. Полностью освобождённая неделя неотличима от никогда не заполненной.
- Предложения для подтверждения: начальное число недель и минимум, порядок вставки, фаза при пропусках, границы и пояс, обработка недоступных участников и неоднозначного времени, разовый итог и запасной маршрут возврата. В D1–D4 описаны предложенные владельцы, зависимости и защита от гонок. Перед передачей сверить итоговый 013 и согласовать контракты.
- `openspec list --json`, `openspec instructions create --json`, `openspec list --specs` — exit 0. Инструкции артефактов прочитаны; отсутствующий фильтр `jq` (127) заменён на `rg`. `openspec validate 014-calendar-templates --strict`, `openspec status --change 014-calendar-templates` — exit 0, валидно, 4/4 артефактов планирования, ни одна задача реализации не отмечена.
- Router: остановка по прямой просьбе. Передачи в реализацию нет до завершения 013 и новой команды пользователя. Код, 013 и основные спецификации не менял, продуктовые тесты и операции записи Git не запускал.

### Проход 2 — 22.12.2026
- Исходное состояние: HEAD `0c50518`. sha256 обоих `Makefile`, `.docker-compose/.env` и `services/backend/.env` совпадают с базой router до и после прохода. В `git status` только чужой `M .gitignore` (не трогал) и неотслеживаемые артефакты 014.
- Сверка с итоговым 013 (код backend и frontend, main specs `calendar-backend` и `calendar-ui`):
  - Маршруты 013 — только GET/POST/DELETE. Ошибки идут через `ClientError`/`NotFoundError`; `RequestValidationError` даёт `400` «Проверьте параметры запроса», `422` вырезается в `Application.openapi`. Шаблоны следуют тому же контракту.
  - Запись расписания сериализуется `pg_advisory_xact_lock(CALENDAR_WORKSPACES_LOCK_KEY)` через `CalendarWorkspaceRepository.lock()`. Создание занятия её берёт, а `CalendarEventService.change_event_time` — нет: перенос в пустую неделю мог бы смешаться с применением. Добавлена дельта `MODIFIED` `calendar-backend` «Изменение времени занятия» и фабрика `get_calendar_event_time_service`; контракт маршрута не меняется.
  - Кнопка «Шаблоны» на `/schedule` меняет `calendar-ui`: добавлена дельта `ADDED` «Переход к шаблонам».
  - Frontend skill допускает в `app/` фичи только `page.tsx`. Решение: вложенный `features/schedule/app/templates/page.tsx`, маршрут `src/app/schedule/templates/page.tsx`; уточнение одной строкой в `.agents/skills/frontend/SKILL.md` и `docs/instructions/frontend.md`.
- Решения (подробно — design D1–D7):
  - D1: миграция `20261222_0007_calendar_templates` (down `20261222_0006`), три таблицы, `String(100)`, без `CheckConstraint` (диапазоны проверяют сущности), уникальный индекс по `lower(name)`, `UNIQUE (template_id, position) DEFERRABLE INITIALLY IMMEDIATE`, каскады шаблон → недели → занятия, `RESTRICT` к ученикам и группам, индекс по `week_id`, регистрация в `models/__init__.py`, физическое удаление.
  - D2–D3: применение берёт advisory-блокировку записи расписания, затем `SELECT … FOR UPDATE` строки шаблона, читает занятость одним запросом и пишет одним `bulk_create`. Правки шаблона берут только FOR UPDATE; создание и переименование — `CALENDAR_TEMPLATES_LOCK_KEY = 7_310_014_216_513_020_014`. Цикла ожидания блокировок нет.
  - D4–D6: 16 маршрутов с UUID в пути, ответ `200`, точные тексты `400`/`404`; DTO в трёх модулях `core/schemas/api/calendar_template*.py`; сервис-владелец и минимальная фабрика DI на каждый маршрут. Новых исключений и проекций нет.
  - D7: фронтенд в фиче `schedule`; `WeekCalendar` получает `formatDayTitle`, форма параметризуется, контекстное меню выносится в общий компонент. Адрес — `?workspace&week&template&templateWeek`, возврат — ссылкой без истории браузера.
  - Предложения Прохода 1 переведены в согласованные требования: 1..52 недели в шаблоне и в применении, по умолчанию одна; копия — после оригинала, новая — в конец; единственную неделю нельзя удалить; фаза `1 + i mod N` без сдвига пропусками; границы недели — местные полуночи в поясе браузера; удалённый участник, несуществующее или неоднозначное время — `400` без записи; итог — разовое сообщение.
- Файлы (только через `apply_patch`): переписаны `proposal.md`, `design.md`, `tasks.md` (отмечена `1.1`), `specs/calendar-templates-backend/spec.md`, `specs/calendar-templates-ui/spec.md` и `docs/tasks/014_calendar_templates.md`; созданы `specs/calendar-backend/spec.md` (MODIFIED) и `specs/calendar-ui/spec.md` (ADDED). Пометки «Только планирование» и «Предложение» убраны. Код, тесты, Makefile, `.env`, `.gitignore` и main specs не изменял; операций записи Git не было. В brief изменена только эта секция.
- Команды: первый `openspec validate 014-calendar-templates --strict` — exit 1 (11 требований длиннее 500 символов); требования разбиты, повтор — exit 0 «is valid». `openspec status --change 014-calendar-templates` — exit 0, 4/4 артефакта. `sha256sum`, `git rev-parse HEAD`, `git status --porcelain=v1 -uall` — exit 0.
- Риски:
  - Перенос занятия 013 теперь ждёт advisory-блокировку. Ожидание `store.calls == ["events.update_time_active"]` в `tests/unit/test_calendar_event_service.py` нужно обновить: блокировка до `update_time_active`.
  - Параметризация `WeekCalendar`, формы и контекстного меню не должна менять поведение `/schedule`: существующие Vitest и `e2e/schedule.spec.ts` должны проходить без правок ожиданий.
  - Применение на 52 недели держит блокировку записи расписания всю транзакцию; для одного преподавателя это допустимо.
  - Проверка перевода часов зависит от базы tzdata в образе backend; тесты должны использовать `Europe/Berlin` и даты 2027 года из спецификации.

#### Handoff для backend
- Порядок реализации:
  1. Миграция `20261222_0007_calendar_templates.py` и модели с регистрацией в `models/__init__.py` (D1).
  2. Сущности, протоколы и репозитории с экспортом в `__init__.py` (D1, D6).
  3. Сервисы, DTO, фабрики DI и маршруты, подключение в `main.py` (D2–D6); блокировка в `change_event_time` через `get_calendar_event_time_service`.
  4. Unit- и API-тесты по задачам 2.1–3.3, включая порядок вызовов блокировок и обновлённое ожидание 013.
  5. Frontend по D7 и задачам 4.1–4.4: Vitest/MSW и `e2e/scheduleTemplates.spec.ts`.
  6. Документация: `README.md`, `docs/instructions/backend.md`, `docs/instructions/frontend.md`, «Не выпущено» в `docs/CHANGELOG.md`, строка о вложенных маршрутах в `.agents/skills/frontend/SKILL.md`.
  7. Проверки из критериев ниже и отметки задач 2.1–5.1.
- Write scope:
  - backend: `services/backend/src/{migration/versions,models,core/entities,core/protocols/repositories,repositories,core/services,core/schemas/api,depends,api}/**`, `services/backend/src/main.py`, `services/backend/tests/**`;
  - frontend: `services/frontend/src/app/schedule/templates/**`, `services/frontend/src/features/schedule/**`, `services/frontend/src/types/{api,ui}/**`, `services/frontend/e2e/scheduleTemplates.spec.ts`;
  - документация: `README.md`, `docs/instructions/backend.md`, `docs/instructions/frontend.md`, `docs/CHANGELOG.md`, `.agents/skills/frontend/SKILL.md` (одна строка);
  - чекбоксы 2.1–5.1 в `openspec/changes/014-calendar-templates/tasks.md` и секция `## Backend` этого brief.
  - Запрещено: оба `Makefile`, `.env`, `.gitignore`, `openspec/specs/**`, остальные артефакты change, generated `openspec-*` skills, новые npm- и Python-зависимости, `git commit`/`tag`/`checkout`/`reset`, архивация change.
- Критерии приёмки:
  - backend: `make format` → `make lint` → `make test` с exit 0 и покрытием всего `src` не ниже 90% (`--cov-fail-under=90`), `uv run basedpyright` без ошибок;
  - контейнеры и миграция: `make be-build && make be`, `make be-migrate`, единственная голова `20261222_0007`; `make fe-build && make fe`;
  - frontend: `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` — exit 0; `npm run test:e2e` для `schedule.spec.ts` и `scheduleTemplates.spec.ts`;
  - OpenAPI: новые пути только GET/POST/DELETE, без `422`, `PUT` и `PATCH`;
  - smoke через опубликованный порт backend (`docker compose port`): позитивные операции с шаблонами, неделями и занятиями; негативные `400`/`404` со строковым `detail`; пример из задачи — `{4, 1}`, повтор — `{0, 5}`; два параллельных `apply` (`&` и `wait`) к временному воркспейсу дают ровно один набор занятий; тестовые данные затем удаляются;
  - в секции `## Backend`: команды с exit code, `git status --porcelain=v1 -uall` и sha256 защищённых файлов до и после; секреты и содержимое `.env` не выводить.

### Проход 3 — 22.12.2026
- Узкая правка по возврату backend через router, DAG не перезапускался. Сверено в коде: `CALENDAR_WORKSPACES_LOCK_KEY = 7_310_014_216_513_020_013`, `SEEDING_LOCK_KEY = 7_310_014_216_513_020_014`, `CALENDAR_TEMPLATES_LOCK_KEY = 7_310_014_216_513_020_015` (закреплено в `test_calendar_repositories.py`).
- `design.md` D3: ключ шаблонов исправлен с `…020_014` на `…020_015`, явно указано отличие от обоих ключей. Запись Прохода 2 с `…020_014` устарела. В остальных артефактах change и в `docs/tasks/014_calendar_templates.md` значения не было; другие требования не менялись.
- `openspec validate 014-calendar-templates --strict` — exit 0 «is valid». Код, тесты, чекбоксы `tasks.md`, чужие секции brief и Git не трогал; make/npm не запускал.

## Backend

### Проход 1a — 22.12.2026 (backend-часть)
- Исходное состояние (17:2x МСК): HEAD `0c50518`; незакоммиченные backend-правки прохода 1 (не проверенные) взяты стартовой точкой; чужой `M .gitignore` не трогал. sha256 до и после прохода совпадают: `Makefile` 90a58342…2615, `services/backend/Makefile` e5ad6642…e594, `.docker-compose/.env` 4dcda909…50, `services/backend/.env` ef7736c0…19, `.gitignore` 3a050bb3…12. Содержимое `.env` не читал и не выводил.
- Сверка с D1–D6 и спецификациями (`calendar-templates-backend`, `calendar-backend`): миграция, модели, Entity, протоколы, репозитории, три сервиса, DTO, 9 фабрик DI, 15 маршрутов и блокировка в `CalendarEventService.change_event_time` (через новую `get_calendar_event_time_service`) соответствуют design. SQL `swap_positions` проверен компиляцией: подзапросы позиций не коррелируют с целевой строкой.
- Отклонение от буквы D3 (решение для planner): `CALENDAR_TEMPLATES_LOCK_KEY = 7_310_014_216_513_020_015`, а не `…020_014`: значение из design совпадает с существующим `SEEDING_LOCK_KEY` (013), тогда как D3 требует «новый» ключ. Оставлено `…015` (закреплено тестом `test_calendar_repositories.py`); требуется правка числа в design planner-ом.
- Исправлено в этом проходе: 2 ошибки mypy в тестах (тип хука `on_lock` в `tests/calendar_template_fakes.py`, повторное имя `body` в `tests/api/test_calendar_templates.py`); 18 строк длиннее 119 (ruff format + ручной перенос двух строковых литералов в `core/entities/calendar_template_event.py` и тестах); документация.
- Изменённые файлы (только write scope):
  - новые backend: миграция `20261222_0007_calendar_templates.py`; `models/calendar_template{s,_weeks,_events}.py`; `core/entities/calendar_template{,_week,_event}.py`; 3 протокола `calendar_template*_repository_protocol.py`; 3 репозитория; `core/services/calendar_template{,_week,_event}_service.py`; `core/schemas/api/calendar_template{s,_weeks,_events}.py`; `api/calendar_template{s,_weeks,_events}.py`;
  - изменённые backend: `__init__.py` пакетов (entities, protocols, schemas/api, services, models, repositories), `depends/{repositories,services}.py`, `main.py`, `api/calendar_events.py`, `core/services/calendar_event_service.py`, `calendar_workspace_repository{,_protocol}.py` (docstring/комментарий ключа);
  - тесты: новые `tests/api/test_calendar_templates.py`, `tests/calendar_template_fakes.py`, `tests/unit/test_calendar_template_{service,week_service,event_service,repositories,storage}.py`; изменённые `test_calendar_workspaces.py`, `test_errors.py`, `calendar_fakes.py`, `test_calendar_event_service.py`, `test_calendar_repositories.py`, `test_student_storage.py` (голова `20261222_0007`);
  - `docs/instructions/backend.md`: раздел «Шаблоны расписания (014)» — таблицы и миграция 0007, маршруты, правила недель, применение, блокировки, ограничения повтора, тексты `detail`; в разделе 013 обновлены строки о шаблонах и блокировке переноса;
  - `openspec/changes/014-calendar-templates/tasks.md`: отмечены 2.1–2.4, 3.1–3.3.
- Команды (собственный запуск, exit code):
  - стартовые: `make lint` — 2 (2 ошибки mypy), `make test` — 0, `uv run basedpyright` — 0;
  - `make format` — 2 (ruff check: 17×E501, до `ruff format` не дошёл) → `uv run ruff format .` — 0 (10 файлов) → `make format` — 2 (2×E501 в литералах) → правка → `make format` — 0 → `make lint` — 2 (flake8 E501, тест хранения) → правка;
  - итог: `make format` — 0 (`git status` вне scope пуст) → `make lint` — 0 (mypy 190 файлов, flake8) → `make test` — 0: 695 passed, из них 125 тестов шаблонов; coverage всего `src` 99,50% (новые модули 100%), архитектурные тесты зелёные → `uv run basedpyright` — 0 (0 errors, 0 warnings);
  - `make be-build` — 0; `make be-migrate` — 0 («Running upgrade 20261222_0006 -> 20261222_0007»); `make be` — 0, контейнер `healthy`; `alembic heads` в контейнере — `20261222_0007 (head)` (единственная); `alembic_version` = `20261222_0007`; в БД FK шаблон→недели→занятия `CASCADE`, к ученикам/группам `RESTRICT`, `uq_calendar_template_weeks_template_id_position` deferrable, индексы `uq_calendar_templates_lower_name`, `ix_calendar_template_events_week_id`.
- OpenAPI живого backend (`GET /openapi.json`): 11 новых путей, методы только GET/POST/DELETE; во всём API нет PUT/PATCH и `422`; у 13 схем `CalendarTemplate*` и всех их полей русские описания, у path-параметров — русские `description`. Ответы маршрутов: 200/400/401/404/500.
- Smoke (17:37–17:38 МСК; адрес из `docker compose -p teachloom-backend … port backend-service 8000` → `127.0.0.1:8400`; вход `POST /auth/login` dev-паролем из `services/frontend/scripts/test-e2e.sh`, cookie только в переменной оболочки, не выводилась; временных скриптов и файлов нет):
  - `/health` 200 `{"status":"ok"}`; без cookie `GET /calendar-templates` — 401 «Требуется авторизация»; `PUT /calendar-templates` — 400 «Запрос не может быть выполнен».
  - Пример задачи (временный воркспейс, ученик, группа; шаблон « Smoke 014 … » с 2 неделями → имя обрезано, позиции [1, 2]; А — ученик Пн 600–660, Б — группа Ср 720–780; занятие 20.01.2027): apply `2027-01-11`, 5, `Europe/Moscow` → 200 `{created_events:4, skipped_weeks:1}`, занятия 11.01, 25.01, 08.02 07:00Z (А) и 03.02 09:00Z (Б); повтор → `{0, 5}`. Перенос А на 690–750 и удаление занятия 25.01 → повтор `{1, 4}`, 25.01 заполнена в 08:30Z по новой версии, прочие не изменены.
  - Недели: добавление → позиция 3; копия W1 → позиция 2, новые id занятий; очистка W1 → копия сохранила занятие; обмен W1↔W3 и удаление W2 → порядок без пропусков; занятие Вс 1380–1440 создано и удалено (200); переименование в «Smoke Ёлка …» — 200.
  - Негативные (все со строковым `detail`): 400 — `weeks_count=0`, пробельное имя, дубликат «елка»/«Ёлка», вторник, 53 недели, `Mars/Base`, `start_week=abc` и `not-a-uuid` («Проверьте параметры запроса»), удаление единственной недели (очистка её — 200), обмен с собой и с чужим шаблоном, `weekday=8`, `end_minute=1445`, без участника, несуществующий ученик, перевод часов Europe/Berlin 28.03.2027 02:30; 404 — неизвестные шаблон, воркспейс, занятие шаблона, неделя, копия удалённой недели, повторное удаление шаблона и список его недель.
  - Параллельность: 3 раунда по два одновременных apply (process substitution) к временному воркспейсу — в каждом `{3,0}` и `{0,1}`, по одному занятию на слот; отдельный прогон `&` + `wait` (wait exit 0) на 4 недели — `{12,0}` и `{0,4}`, 12 занятий без дублей.
  - Удаление шаблона после применения — занятия воркспейса остались (5), без полей источника. Очистка через API: шаблоны удалены физически, временные воркспейсы, ученики и группа — мягко (конвенция 013); в БД `calendar_templates`/`_weeks`/`_events` = 0, активных занятий smoke-воркспейсов 0.
- `git status --porcelain=v1 -uall` (кратко): 21 `M` (20 backend + `docs/instructions/backend.md`; `.gitignore` — чужой), 39 `??` (29 backend-файлов 014, brief, задача, 8 артефактов change). HEAD `0c50518`, коммитов, тегов и переключений не было.
- Не проверялось: `alembic downgrade 20261222_0006` на живой БД (откат проверен unit-тестом с подменой `op`); `make test-infra`; frontend, README, CHANGELOG, frontend skill/инструкция (проход 1b, задачи 4.1–4.4 и остаток 5.1).
- Риски: (1) ключ advisory шаблонов расходится с числом в D3 (см. выше); (2) параметр cookie `access_token` в OpenAPI без описания — наследие общей `require_teacher_access`, как у всех защищённых маршрутов 013; (3) перенос занятия 013 теперь ждёт применения шаблона (принятый риск D3); (4) проверка перевода часов зависит от tzdata образа — в контейнере Europe/Berlin отработал корректно.

#### Контракт API для frontend (проход 1b)
Все маршруты — cookie преподавателя, успех 200, ошибки `{"detail": "<строка>"}`.
- `GET /calendar-templates` → `CalendarTemplateCard[]` `{id, name}` (по имени без регистра и ё/е, затем id).
- `POST /calendar-templates` `CalendarTemplateCreateRequest {name, weeks_count?=1}` → `CalendarTemplateCard`.
- `POST /calendar-templates/{template_id}` `CalendarTemplateRenameRequest {name}` → `CalendarTemplateCard`.
- `DELETE /calendar-templates/{template_id}` → `CalendarTemplateDeleteResponse {status:"ok"}`.
- `POST /calendar-templates/{template_id}/apply` `CalendarTemplateApplyRequest {workspace_id, start_week:"YYYY-MM-DD", weeks_count, timezone}` → `CalendarTemplateApplyResponse {created_events, skipped_weeks}`.
- `GET /calendar-templates/{template_id}/weeks` → `CalendarTemplateWeekCard[]` `{id, template_id, position}` по позиции.
- `POST /calendar-templates/{template_id}/weeks` (без тела) → `CalendarTemplateWeekCard` (новая последняя).
- `POST /calendar-template-weeks/{week_id}/duplicate` (без тела) → `CalendarTemplateWeekCard` (копия, позиция исходной + 1).
- `POST /calendar-template-weeks/{week_id}/clear` (без тела) → `CalendarTemplateWeekStatusResponse {status:"ok"}`.
- `POST /calendar-template-weeks/{week_id}/swap` `CalendarTemplateWeekSwapRequest {other_week_id}` → `CalendarTemplateWeekStatusResponse`.
- `DELETE /calendar-template-weeks/{week_id}` → `CalendarTemplateWeekStatusResponse`.
- `GET /calendar-template-weeks/{week_id}/events` → `CalendarTemplateEventCard[]` `{id, week_id, student_id|null, group_id|null, weekday 1..7, start_minute 0..1439, end_minute 1..1440}` по дню, началу, id.
- `POST /calendar-template-weeks/{week_id}/events` `CalendarTemplateEventCreateRequest {student_id?, group_id?, weekday, start_minute, end_minute}` → `CalendarTemplateEventCard`.
- `POST /calendar-template-events/{event_id}/time` `CalendarTemplateEventTimeRequest {weekday, start_minute, end_minute}` → `CalendarTemplateEventCard`.
- `DELETE /calendar-template-events/{event_id}` → `CalendarTemplateEventDeleteResponse {status:"ok"}`.
- Контракт `POST /calendar-events/{event_id}/time` (013) не изменился.

### Проход 1c — 22.12.2026 (статические проверки frontend)

- Исправленные файлы: нет — код, тесты и документация прохода 1b прошли проверки без правок.
- Из `services/frontend`: `npm run lint` → exit 0; `npm run typecheck` → exit 0;
  `npm test` → exit 0 (Vitest: 48 файлов, 351 тест, все прошли);
  `npm run build` → exit 0 (маршрут `/schedule/templates` собран статически).
- `ScheduleScreen.test.tsx` и `WeekCalendar.test.tsx` (013) только дополнены
  (ссылка «Шаблоны», `formatDayTitle`); прежние ожидания `/schedule` сохранены.
- Документация сверена: CHANGELOG — одна запись 014 в «Не выпущено» (15 маршрутов
  backend подтверждены по `api/calendar_template*.py`); frontend skill — одна строка
  о вложенных маршрутах; README и инструкция frontend ссылаются на существующие
  модули и тесты, результатов прогонов не заявляют.
- Осталось на 1d: пересборка frontend-контейнера, `npm run test:e2e`
  (`e2e/scheduleTemplates.spec.ts` не запускался), backend `make format` → `make lint`
  → `make test` и `uv run basedpyright`, ручная проверка UI.

### Проход 1d — 22.12.2026 (живая проверка и handoff)

- Время: 18:2x–18:35 МСК; HEAD `0c50518`, коммитов, тегов, переключений, stash/reset не было; DAG заново не запускался, требования не менялись.
- sha256 до и после прохода совпадают: `Makefile` 90a58342…, `services/backend/Makefile` e5ad6642…, `.docker-compose/.env` 4dcda909…, `services/backend/.env` ef7736c0…, `.gitignore` 3a050bb3… (чужой dirty diff, не трогал). Содержимое `.env` не читал.
- Стенд (из корня): `make fe-build` — 0, `make fe` — 0; `teachloom-frontend-service` Up на `:3400`, `teachloom-backend-service` healthy на `:8400`. HTTP: `/` 200, `/schedule` 200, `/schedule/templates` 200; `GET /health` 200 `{"status":"ok"}`.
- E2E (`npm run test:e2e -- e2e/schedule.spec.ts e2e/scheduleTemplates.spec.ts`, репортер из конфигурации `list` — по правилу маскирования секретов инструкции frontend, без `--reporter`):
  - прогон 1 (код прохода 1b без правок) — exit 0, 3 passed: 2 теста `schedule.spec.ts` (регресс 013) и 1 `scheduleTemplates.spec.ts`;
  - прогон 2 (после усиления проверок и пересборки) — exit 0, 3 passed.
  - Сценарий шаблонов проверяет пример задачи: apply → `{created_events: 4, skipped_weeks: 1}` (частично занятая неделя пропущена), повтор → `{0, 5}` без дублей, ошибка удалённого ученика «Занятия не созданы», возврат в исходный воркспейс и неделю с занятиями 11.01–08.02.
- Исправления (усиление проверок, код приложения не менялся):
  - `services/frontend/e2e/scheduleTemplates.spec.ts`: после перезагрузки — состав главного меню ровно «Проекты», «Расписание», «Ученики» и выделено только «Расписание» (сценарий «Перезагрузка» `calendar-templates-ui`, задача 4.1);
  - `src/features/schedule/ui/ScheduleTemplatesScreen.test.tsx`: в селекторе только шаблоны и «Добавить шаблон», у шаблона ровно две кнопки, нет импорта/клонирования/копирования шаблона (задача 4.2); первая версия падала на повторном открытии списка после `Escape` — проверка перенесена на уже открытый список;
  - `docs/instructions/frontend.md`: в описании e2e добавлена проверка меню.
- Повтор frontend после правок (из `services/frontend`): `npm run lint` — 0, `npm run typecheck` — 0, `npm test` — 0 (48 файлов, 351 тест), `npm run build` — 0 (`/schedule/templates` статический); `make fe-build` — 0, `make fe` — 0, `/schedule` и `/schedule/templates` — 200.
- Очистка тестовых данных (API, cookie только в переменной оболочки): до и после обоих прогонов `GET /calendar-templates` — 0 записей, `/calendar-workspaces` — 2, `/students` — 27, `/student-groups` — 7, записей с `E2E` в имени — 0. Временные воркспейсы, ученики и группы удаляются мягко (конвенция 013), шаблоны — физически.
- Backend контрольно (`services/backend`): `uv run ruff check .` — 0, `uv run ruff format --check .` — 0 (190 файлов); `make lint` — 0 (mypy 190 файлов, flake8); `make test` — 0: 695 passed, coverage 99,50% (порог 90%); `uv run basedpyright` — 0 (0 errors, 0 warnings); `make format` — 0, хэш рабочего дерева (`git diff` + неотслеживаемые) до и после совпал — файлов не изменил. Дефектов backend e2e не выявил, `make be-build`/`make be` не требовались.
- Smoke API (`127.0.0.1:8400`): `/health` 200; `GET /calendar-templates` без cookie — 401, с cookie — 200 `[]`; неизвестный шаблон `…/weeks` — 404 «Шаблон не найден»; `weeks_count=0` — 400 «Число недель шаблона должно быть от 1 до 52»; `not-a-uuid` — 400 «Проверьте параметры запроса». Полная матрица smoke — проход 1a.
- `openspec/changes/014-calendar-templates/tasks.md`: отмечены 4.1, 4.2, 4.3, 4.4, 5.1 (все пункты задачи — [x]). Основания: 4.1 — Vitest URL-состояния/ссылки «Шаблоны», `MainScreenLayout.test.tsx` (013) и e2e меню/прямой вход/перезагрузка/возврат, README/инструкция/строка frontend skill есть; 4.2 — Vitest/MSW пустое состояние, создание, переименование, удаление, пять действий, отмена подтверждения, отсутствие импорта/копирования; 4.3 — Vitest создание/перенос/границы/удаление, точные тела запросов без дат, нет поля «Дата», тесты 013 только дополнены; 4.4 — e2e выше, CHANGELOG «Не выпущено»; 5.1 — команды этого прохода и 1a.
- `git status --porcelain=v1 -uall | wc -l` — 103 (33 `M`, 70 `??`): backend 48 (35 `src`, 13 `tests`); frontend 39 (38 `src/**` из них 8 `M`, 1 `e2e/scheduleTemplates.spec.ts`); документация `README.md`, `docs/CHANGELOG.md`, `docs/instructions/{backend,frontend}.md`, `.agents/skills/frontend/SKILL.md`; задача `docs/tasks/014_calendar_templates.md`, brief; 8 артефактов `openspec/changes/014-calendar-templates/`; чужой `M .gitignore`.
- Не проверялось: ревизия Alembic напрямую в этом проходе — `docker exec … alembic current` завис (вероятно, `uv run` в образе), процессы завершены внутри контейнера, backend остался healthy; ревизия `20261222_0007` подтверждена в 1a, работоспособность таблиц 0007 — живым API и e2e. Не запускались `make test-infra`, полный `npm run test:e2e` (только два spec расписания), ручная визуальная проверка UI в браузере, `alembic downgrade` на живой БД.
- Риски: (1) расхождение ключа advisory с числом в D3 (из 1a, решение за planner); (2) проверка «нет импорта/копирования» отрицательная по текстам и по составу списка — новые элементы с иными названиями она не поймает; (3) мягко удалённые e2e-воркспейсы/ученики накапливаются в БД (конвенция 013).
- Готовность: backend и frontend 014 готовы к независимому quality_gate; PASS не разрешает завершение и релиз.


## Quality_gate

### Проход 1 — 22.12.2026
- Время: 18:3x–18:43 МСК. Роль только quality_gate: DAG не перезапускался, продукт не исправлялся, change не архивировался, операций записи Git не было. Отчёты backend 1a/1c/1d учтены как сообщения исполнителя; ниже — только собственные проверки.
- Baseline (собственная сверка): HEAD `0c50518`; sha256 `Makefile` 90a58342…, `services/backend/Makefile` e5ad6642…, `.docker-compose/.env` 4dcda909…, `services/backend/.env` ef7736c0… — совпадают с базой до и после прохода; `.gitignore` 3a050bb3… — только исходная строка `temp/` пользователя. Содержимое `.env` не читалось.
- Diff и границы: `git status --short -uall` — 103 записи, `git diff --stat` — 33 файла (+668/−84). Все изменения в согласованном scope: backend `src`/`tests`, frontend `src/app/schedule/templates`, `src/features/schedule`, `src/types/{api,ui}`, `e2e/scheduleTemplates.spec.ts`, `README.md`, `docs/instructions/{backend,frontend}.md`, одна запись в «Не выпущено» `docs/CHANGELOG.md`, одна строка `.agents/skills/frontend/SKILL.md`, артефакты change, задача, brief. `openspec/specs/**`, оба Makefile, `.env`, compose, `pyproject.toml`, `package.json`/lock не тронуты; версии 0.2.0 без bump; главное меню (`MainScreenLayout.tsx`) не менялось.
- Архитектура backend (чеклист 1–10):
  - Три репозитория с `Protocol` в `core/protocols/repositories/`, имена `*_repository.py`/`*_protocol.py`, SQL в репозиториях, без `commit`/`rollback`/`sessionmaker`. DI отдаёт протоколы; все 13 фабрик репозиториев — `Depends(get_session, scope="function")`, без `SessionFactory()`.
  - Сервисы `CalendarTemplate{,Week,Event}Service` импортируют только `core.protocols`, `core.schemas.api`, `core.entities`, `core.exceptions`. Обращений к `.session`/`.commit()` нет; снаружи пакетов нет импортов `core.services.<module>` и `models.<module>`.
  - 15 маршрутов: только GET/POST/DELETE, UUID в путях с `Path(description)`, тонкие (Depends + вызов), без модульных алиасов `Annotated`. Фабрики DI соответствуют таблице D4 и не тянут лишних зависимостей (например, список шаблонов — один репозиторий, применение — семь).
  - DTO разнесены по трём модулям `core/schemas/api/calendar_template{s,_weeks,_events}.py`, наследуют `BaseSchema`; у всех классов Entity и схем есть docstring, у всех полей — `Field(default=..., description=…)`. В живом OpenAPI нет схем `CalendarTemplate*` и полей без описания. Новых исключений и проекций нет: только `ClientError`/`NotFoundError`.
  - Модели: `String(100)`, `SmallInteger`/`Integer`, без `CheckConstraint`, регистрация в `models/__init__.py`. Миграция `20261222_0007` (down `20261222_0006`) соответствует D1; в живой БД `alembic_version` = `20261222_0007`.
  - `change_event_time` 013 через новую `get_calendar_event_time_service` берёт `workspaces.lock()` до `update_time_active` (тест 013 обновлён ровно на это ожидание).
- Требования spec, сверено по коду:
  - Позиции недель 1..52; добавление в конец, копия на `p+1` со сдвигом; удаление единственной недели — 400, удаление со сдвигом −1.
  - Фаза `offset % N` не зависит от пропусков. Занятость — пересечение полуинтервала местных полуночей с неудалёнными занятиями воркспейса; неделя пропускается целиком.
  - Порядок D3 в применении: advisory записи расписания → `get_active` → `FOR UPDATE` шаблона → чтения → один `bulk_create`. Проверки пояса, участников и перевода часов выполняются до записи. Ссылок на шаблон и истории применений нет.
- Команды (собственный запуск, последовательно):
  - `services/backend`:
    - `make format` — 0: ruff «All checks passed», 190 файлов без изменений. Хэш `git diff` и неотслеживаемых файлов до и после совпал: `838e8565…`.
    - `make lint` — 0: mypy 190 файлов, flake8.
    - `make test` — 0: 695 passed, coverage всего `src` 99,50% (`--cov-fail-under=90`, без omit), новые модули 100%.
    - `uv run basedpyright` — 0: 0 errors, 0 warnings.
  - `services/frontend`: `npm run lint` — 0; `npm run typecheck` — 0; `npm test` — 0 (48 файлов, 351 тест); `npm run build` — 0 (`/schedule/templates` статический).
  - `openspec validate 014-calendar-templates --strict` — 0 («is valid»); в `tasks.md` 13 из 13 пунктов отмечены.
- Живая среда (адреса из `docker compose … port`: backend `0.0.0.0:8400`, frontend `0.0.0.0:3400`). Образы собраны после последних правок исходников: frontend — 18:32, backend — 17:34 при последней правке backend 17:33. Вход — dev-паролем из `scripts/test-e2e.sh`, cookie только в переменной оболочки, ничего не выводилось.
  - `GET /health` — 200 `{"status":"ok"}`; `/`, `/schedule`, `/schedule/templates` — 200.
  - OpenAPI: 11 путей шаблонов, методы только delete/get/post, коды 200/400/401/404/500; во всём API нет `422`, PUT и PATCH.
  - Позитивные сценарии:
    - Пример задачи на временном воркспейсе: `{4,1}`, повтор — `{0,5}`. Занятия 11.01, 25.01, 08.02 в 07:00Z (А), 03.02 в 09:00Z (Б), занятое 20.01 сохранено.
    - Добавление недели — позиция 3; копия W1 — позиция 2; порядок после операций: W1, копия, W2, новая.
    - Переименование — 200; очистка единственной недели — 200.
    - Два одновременных `apply` (`&` + `wait`, exit 0) дали `{3,0}` и `{0,3}`, в воркспейсе ровно 3 занятия.
    - После удаления шаблона все 5 занятий воркспейса на месте.
  - Негативные сценарии, у всех строковый `detail`:
    - 400: обмен с собой, обмен с чужим шаблоном, удаление единственной недели, перевод часов Europe/Berlin 28.03.2027 (занятий не создано), `weeks_count` 0 и 53, применение на 53 недели, дубликат «qg014 елка…», пробельное имя, вторник, `Mars/Base`, `start_week=abc`, `not-a-uuid`, `weekday=8`, `end_minute=1445`, без участника, `PUT`.
    - 404: шаблон (список недель, `apply`, повторное удаление), воркспейс, неделя, занятие шаблона.
  - E2E: `npm run test:e2e -- e2e/schedule.spec.ts e2e/scheduleTemplates.spec.ts` (репортер из конфигурации) — 0, 3 passed.
  - Очистка: шаблоны удалены физически (`calendar_templates`/`_weeks`/`_events` = 0). Два временных воркспейса `QG014 …` удалены через API мягко вместе с занятиями (активных занятий 0, конвенция 013). Активных воркспейсов 2, с `e2e` в имени — 0. Учеников и групп не создавал.
- Frontend (D7 и frontend skill):
  - Маршрут `src/app/schedule/templates/page.tsx` делегирует в `features/schedule/app/templates/page.tsx`; запросы идут через сервисы фичи с Zod (`parseOrThrow`) для всех ответов; хардкода адресов нет.
  - Кнопка «Шаблоны» на `/schedule` и «Вернуться в расписание» на экране шаблонов присутствуют. Календарь шаблона использует `formatDayTitle`, форма — поле «День недели» вместо «Дата»; полей CRM нет.
  - `git diff` `ScheduleScreen.test.tsx` и `WeekCalendar.test.tsx` — только добавленные строки, ни одно ожидание 013 не удалено и не ослаблено.
- Документация: разделы «Шаблоны расписания» в инструкциях backend и frontend, строка README и запись CHANGELOG фактические. Все упомянутые в добавленных строках файлы `.py`/`.ts`/`.tsx`/`.css` существуют, заявлений о результатах прогонов нет. Ключ `…020_015` совпадает с D3 после Прохода 3 planner. Brief заполнен владельцами в своих секциях.
- Решение: **PASS**, дефектов нет.
- Замечания без влияния на решение:
  - Запись Planner Прохода 2 с ключом `…020_014` устарела (исправлено в Проходе 3).
  - Отрицательная проверка «нет импорта/копирования шаблона» в Vitest завязана на тексты (риск из 1d).
  - Мягко удалённые тестовые воркспейсы копятся в БД (конвенция 013).
  - `alembic downgrade` на живой БД и `make test-infra` не запускались.
- PASS не разрешает архивацию, sync main specs, commit, tag и релиз.
