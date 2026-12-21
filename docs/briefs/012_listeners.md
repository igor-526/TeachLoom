# Бриф: 012_listeners

## Общий контекст — владелец router
- Задача: `docs/tasks/012_listeners.md`; change: `012-listeners`.
- Область: база учеников и групп преподавателя — backend (таблицы, API, дерево
  с псевдогруппой «Без группы», поиск) и frontend (раздел «Ученики», дерево,
  модальные окна ученика и группы, редактор состава).
- Решения пользователя (2026-12-21):
  1) колонки «Действия» нет; удаление ученика и группы — только кнопкой «Удалить»
     в модальном окне в режиме изменения, с подтверждением; исключение ученика
     из группы — через модалку ученика или группы;
  2) «Без группы» показывается всегда, даже пустой; управляет backend;
  3) поиск по словам ФИО, регистронезависимый, «ё» = «е»;
  4) состав группы — перетаскивание и кнопка-стрелка у каждого ученика;
  5) группы в дереве не сворачиваются.
- Решения пользователя, проход 2 (2026-12-21):
  6) мягкое удаление учеников, групп и связей; удаление ученика помечает его и
     его связи, удаление группы — её и её связи, ученики не затрагиваются;
     ученика можно удалить и исключить из групп в его модальном окне;
  7) поиск только по ученикам, наименования групп не ищутся; при поиске секции
     без совпадений не показываются, включая «Без группы»; без поиска
     «Без группы» показывается всегда;
  8) остальные решения planner прохода 1 подтверждены.
- Решения пользователя, проход 3 (2026-12-21, после PASS): убрать шапку «ФИО»;
  фамилия необязательна; модалка открывается нажатием на всю строку, а не на ссылку;
  группы оформлены как «Без группы»; ученики не полужирные; счётчик в круглых скобках.
  Команда на реализацию дана тем же сообщением.
- Запреты: оба Makefile read-only; `docs/tasks/012_listeners.md` не изменять;
  архивация, sync main specs, релиз, коммит, тег, новая ветка — не разрешены.
  Реализация разрешена командой пользователя 2026-12-21 («доработай артефакты
  и приступай к реализации»); PASS не разрешает архивацию, релиз и коммит.
- Исходная база: HEAD `dc97732`; `git status --porcelain=v1 -uall` до прохода —
  `?? docs/tasks/012_listeners.md`.
- Защищённые файлы (sha256): `Makefile` `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`,
  `services/backend/Makefile` `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`.
- Статус: повторный PASS, спецификации синхронизированы, change архивирован.

## Правила совместного заполнения
- Каждый агент дополняет только свою секцию узким patch, не переписывает файл.
- Каждый проход добавляется с датой и номером, прежние записи сохраняются.

## Router
### Проход 1 — 2026-12-21
- Маршрут: router → planner → (стоп по просьбе пользователя) → backend → quality_gate.
- Write scope planner: `openspec/changes/012-listeners/**`, секция `## Planner`.
- Вопросы planner заданы пользователю и закрыты (см. общий контекст).
- Следующий шаг: backend — только после команды пользователя.

### Проход 2 — 2026-12-21
- Получены ответы пользователя (общий контекст, пункты 6–8) и команда на реализацию.
- Planner, проход 2: артефакты обновлены, `openspec validate 012-listeners --strict` → exit 0.
- Write scope backend — по handoff planner, проход 1 (ниже); чекбоксы `tasks.md`
  отмечает backend по факту выполнения.
- Передача: backend, проход 1.
- 2026-12-21: получен результат backend (проход 1, со слов исполнителя): задачи 1.1–6.2
  выполнены; backend format/lint/test (432, coverage 99.26%)/basedpyright → exit 0;
  frontend lint/typecheck/test (235)/build → exit 0; smoke миграций и curl — ожидаемые
  коды; `make fe-build` → exit 2 (на хосте нет `docker0`).
- Собственная проверка router: HEAD `dc97732`; изменённые и новые пути — только в
  write scope backend; sha256 обоих Makefile прежние;
  `openspec validate 012-listeners --strict` → exit 0; образ `teachloom-frontend:latest`
  создан 18:02:48, контейнер пересоздан, `GET :3400/students` → 200; `docker0` отсутствует.
- Возврат backend для дозавершения 6.3: пересборка через `docker build --network host`
  (exit 0) и `make fe` (exit 0) подтверждена исполнителем, 6.3 отмечена. `make fe-build`
  не работает из-за окружения; Docker не перезапускался.
- Write scope quality_gate: только секция `## Quality_gate` брифа; продукт не исправлять.
- Передача: quality_gate, проход 1.
- 2026-12-21: получено решение quality_gate (проход 1): **PASS**, блокирующих дефектов нет.
  Небольшие замечания: (1) поисковая строка `GET /students/tree?search=` (фрагменты ФИО)
  попадает в access log uvicorn — владелец planner, решение за пользователем;
  (2) `student_group_service.py` импортирует общие функции из `student_service.py`;
  (3) `Folder` дублирует обрезку и проверку длины вместо `strip_text_field` (вне scope).
  Собственная проверка router после gate: HEAD `dc97732`, набор путей не изменился,
  sha256 обоих Makefile прежние, `openspec validate 012-listeners --strict` → exit 0,
  в `tasks.md` неотмеченных задач нет.
- DAG завершён на PASS. Sync main specs, архивация, коммит и релиз — только по отдельной
  команде пользователя.

### Проход 3 — 2026-12-21
- Получены правки пользователя после PASS (общий контекст, проход 3) и команда на реализацию.
- Planner, проход 3: артефакты обновлены, `openspec validate 012-listeners --strict` → exit 0.
- Передача: backend, проход 2 (задачи группы 7 `tasks.md`), затем quality_gate, проход 2.

### Проход 4 — 2026-12-21
- Пользователь разрешил синхронизацию, архив, коммит, push в main и релиз.
  Повторный gate: PASS по 7.1–7.4. Правка `temp/` в `.gitignore` вне задачи.
- Сверены `students-backend`, `students-ui`, `frontend-navigation` с дельтами.
  Архив `openspec/changes/archive/2026-12-21-012-listeners/`, выполнено 21/21.
  `openspec validate --all --strict` → 0 (25/25), активных изменений нет.
- Коммит задачи `148eed9`. Релиз 0.2.0 от 2026-12-21: новый раздел и расширение API,
  включая ранее подготовленное обновление навигации 011. Коммит `ec1b477`,
  аннотированный тег `0.2.0`. Версии пакетов и lock-файлов синхронизированы.
- После повышения версии: backend `uv sync --locked`, ruff, `make lint`, basedpyright,
  `make test` (434 теста, 99,26%); frontend lint, typecheck, тесты (237) и build → 0.
- `git push --atomic` в `main`, `release` и тег → 0. `git ls-remote` подтвердил `ec1b477`.
  GitHub Actions `Deploy release` №50843798186: первый запуск остановлен в
  `StudentsScreen.test.tsx:385` (`pointer-events: none` при клике в тесте удаления).
  `gh run rerun 50843798186 --failed` без изменений кода: проверки, публикация
  обоих образов и деплой на сервер успешны (`gh run watch --exit-status` → 0).
  Риск нестабильного теста остаётся. Итоговый отчёт отправлен только в `main`.

## Planner
### Проход 1 — 2026-12-21
- Прочитано: `project-pipeline`, `agents/planner.md`, задача; образцы
  `010-folders` (модели, миграция, `Folder`, `FolderService`, репозитории,
  `depends/*`, `api/folders.py`), `api/project_accesses.py` (DELETE),
  `MainScreenLayout.tsx`, `ProjectsScreen`/`ProjectsToolbarActions`/`FolderFormModal`,
  main specs `frontend-navigation`, `table-view-layout`. Голова Alembic — `20261221_0004`.
  `configure_sentry.py` не включает `send_default_pii`.
- Артефакты: `openspec/changes/012-listeners/` — `proposal.md`, `design.md`
  (D1–D11), `tasks.md` (6 групп), delta specs `students-backend` (новая),
  `students-ui` (новая), `frontend-navigation` (MODIFIED «Верхнее главное меню»,
  ADDED «Раздел «Ученики»»).
- Решения planner сверх ответов пользователя (design):
  - таблицы `students`, `student_groups`, `student_group_members`; FK членства
    `ON DELETE CASCADE`; пустые отчество и комментарий — `''`; уникальность
    наименования группы по `lower(name)`; «Без группы» зарезервировано (D1, D2);
  - дерево — `GET /students/tree` (владелец `StudentService`), секция
    `{group_id | null, name, students}`; DTO ресурсов не вкладываются друг в друга,
    связи — скалярные UUID (D3);
  - изменение ученика и группы — полная замена с членством, один тип
    `*WriteRequest` на создание и изменение (D3);
  - `StudentService` и `StudentGroupService` с общим `StudentGroupMemberRepository`,
    без фасада; все три репозитория — обязательные зависимости обоих сервисов,
    обоснование в D4;
  - сортировка — `casefold()` + «ё»→«е», tie-breaker `id` (D5);
  - поиск — подстроки по словам, без regex; в панелях состава — та же логика
    на frontend с общими тест-примерами (D6);
  - все изменения под `pg_advisory_xact_lock` в `member_repository.lock()` (D7).
- Проверка: `openspec validate 012-listeners --strict` → сначала exit 1
  (2 warning о длине требований), после разбиения требований → exit 0
  («Change '012-listeners' is valid»).
- Критерии: backend `make format` → `make lint` → `make test` (coverage `src` ≥ 90%),
  `basedpyright`; frontend `lint`/`typecheck`/`test`/`build` и пересборка контейнера;
  smoke — upgrade/downgrade/upgrade миграции и `curl` по skill `smoke`.
- Риски: дублирование правила поиска на двух сторонах; «последний сохранивший прав»
  при полной замене; ФИО — персональные данные (не логировать).
- Handoff backend (после команды пользователя): выполнять `tasks.md` по порядку
  групп 1→6. Write scope: `services/backend/src/**`, `services/backend/tests/**`,
  `services/frontend/src/**`, `docs/instructions/backend.md`,
  `docs/instructions/frontend.md`, `docs/CHANGELOG.md` («Не выпущено»), `README.md`
  при необходимости ссылок, чекбоксы `openspec/changes/012-listeners/tasks.md`
  (отмечает backend по факту), секция `## Backend` брифа. Вне scope: оба Makefile,
  `docs/tasks/**`, остальной `openspec/**`, compose и nginx.

### Проход 2 — 2026-12-21
- Изменения по ответам пользователя:
  - мягкое удаление всех трёх таблиц (`soft_delete_columns()`, `SoftDeleteMixin`);
    FK членства `ON DELETE RESTRICT` вместо `CASCADE`; частичные уникальные индексы
    `WHERE is_deleted = false` (наименование группы и пара связи); повторное
    добавление — новая строка связи; чтения только активных строк (`*_active`);
    удалённые UUID — `404` в пути и `400` в теле (design D1, D4; spec
    «Мягкое удаление ученика и группы», «Невидимость удалённых записей»);
  - поиск только по ученикам; при поиске скрываются секции без совпадений,
    включая «Без группы»; без совпадений — `[]`; UI показывает «Ученики не найдены»
    (design D5, D9; spec «Поиск в дереве», «Поиск и сброс»).
- `openspec validate 012-listeners --strict`: после правок exit 1 (длина двух
  требований, затем требование без сценария), после разбиения → exit 0.
- Handoff backend: без изменений относительно прохода 1, порядок групп задач 1→6.


### Проход 3 — 2026-12-21
- Фамилия необязательна: Entity и `StudentWriteRequest` — `""` по умолчанию, длина 0..100.
  Схема БД и миграция `20261221_0005` не меняются: колонка остаётся `NOT NULL`, пустая
  строка означает «нет», как у отчества; строки пишутся только через Entity.
- Порядок учеников — по непустым частям ФИО (фамилия, имя, отчество), чтобы ученик без
  фамилии стоял по имени, а не в начале (design D5 п. 7; spec «Списки учеников и групп»).
- UI: нет шапки колонок; открытие нажатием на строку с поддержкой клавиатуры; группы
  оформлены как «Без группы»; ученики обычным начертанием; счётчик «(N)»; формат ФИО
  без фамилии — «Имя О.» (design D8–D10; spec «Оформление строк дерева», «Открытие
  записи нажатием на строку»). Исключение из `table-view-layout`: у дерева нет шапки
  колонок, поэтому требование о закреплённой шапке к нему неприменимо.
- `tasks.md`: группа 7 (7.1–7.4). `openspec validate 012-listeners --strict`: exit 1
  (длина требования дерева), после сокращения → exit 0.
- Handoff backend, проход 2: write scope прежний; выполнить 7.1–7.4.

## Backend

### Проход 1 — 2026-12-21

**Статус:** задачи 1.1–6.2 `openspec/changes/012-listeners/tasks.md` отмечены `[x]` по факту выполнения и проверки; 6.3 — см. «Пересборка контейнера frontend». Архивации, sync specs, bump, commit, tag, ветки не было. Проход шёл в два захода одной роли: первый (группы 1–3 и заготовки frontend) прервался из-за отказа инструментов среды, второй закончил 4.1–6.3 и перезапустил все проверки. Исходная база — HEAD `dc97732`, не менялась.

**Изменённые файлы**
- Backend, новые: `models/{students,student_groups,student_group_members}.py`, `migration/versions/20261221_0005_students.py`; `core/entities/{student,student_group,student_group_member}.py`; протоколы `core/protocols/repositories/{student,student_group,student_group_member}_repository_protocol.py`; `repositories/{student,student_group,student_group_member}_repository.py`; `core/schemas/api/{students,student_groups}.py`; `core/services/{student_service,student_group_service}.py`; `api/{students,student_groups}.py`.
- Backend, изменённые: `core/entities/base.py` (общая `strip_text_field`), `depends/{repositories,services}.py`, `main.py`, реэкспорты `__init__.py` (`models`, `repositories`, `core.entities`, `core.protocols.repositories`, `core.schemas.api`, `core.services`).
- Backend-тесты: новые `tests/student_fakes.py`, `tests/api/test_{students,student_groups}.py`, `tests/unit/test_student_{service,group_service,repositories,storage}.py`; изменены `tests/api/test_errors.py` (новые маршруты в списке `401`) и `tests/unit/test_folder_storage.py` (тест единственной головы Alembic перенесён в `test_student_storage.py` с головой `20261221_0005`).
- Frontend, новые: `src/app/students/page.tsx`; `src/types/api/{students,studentGroups}.ts`, `src/types/ui/studentsTable.ts`; `features/students/app/page.tsx`; `services/{students,studentGroups}.ts`; хуки `useStudentsTree`, `useStudentEditor`, `useStudentGroupEditor`, `useGroupMembers`; UI `StudentsScreen`, `StudentsTable`, `StudentFormModal`, `StudentGroupFormModal`, `GroupMembersEditor`, `students.css`; тесты `services/{students,studentGroups}.test.ts`, `hooks/studentsHooks.test.ts`, `ui/StudentsScreen.test.tsx`.
- Frontend, изменённые: `src/app/MainScreenLayout.tsx` (пункт «Ученики», выбор по маршруту) и `MainScreenLayout.test.tsx`.
- Документация: `docs/instructions/backend.md` (раздел «Ученики и группы»), `docs/instructions/frontend.md` (раздел «Ученики», меню в разделе 011), `docs/CHANGELOG.md` (под «Не выпущено», без bump).

**Проверки (последний прогон после всех правок)**

| Команда | Exit | Результат |
|---|---|---|
| `services/backend`: `make format` | 0 | 134 files left unchanged — diff форматирования нет |
| `services/backend`: `make lint` (mypy + flake8) | 0 | mypy: no issues in 134 source files |
| `services/backend`: `make test` | 0 | 432 passed, coverage всего `src` 99.26% (новые модули — 100%) |
| `services/backend`: `uv run basedpyright` | 0 | 0 errors, 0 warnings |
| `services/frontend`: `npm run lint` | 0 | без предупреждений |
| `services/frontend`: `npm run typecheck` | 0 | — |
| `services/frontend`: `npm test` | 0 | 35 файлов, 235 тестов (фича учеников — 4 файла, 33 теста; меню — +5) |
| `services/frontend`: `npm run build` | 0 | маршрут `/students` собран статически |

**Smoke (2026-12-21 17:54–18:00 МСК)**
- Адрес backend — `docker compose … port backend-service 8000` → `127.0.0.1:8400`; сервис монтирует `src` с `--reload`, новый код уже работал. `GET /health` → `200 {"status":"ok"}`.
- Миграции через `docker compose … run --rm -T backend-migration uv run --no-sync alembic -c alembic.ini …`: `current` → `20261221_0004`; `upgrade head` (0004 → 0005) exit 0; `current` → `20261221_0005 (head)`; `downgrade 20261221_0004` (0005 → 0004) exit 0; `upgrade head` exit 0; `current` → `20261221_0005 (head)`.
- Защита включена: `GET /students/tree` без cookie → `401`. Вход `POST /auth/login` паролем локального окружения разработки; токен только в переменной оболочки, не выводился.
- Сценарии `curl` (синтетические ФИО): дерево пустой БД → `200 [{"group_id":null,"name":"Без группы","students":[]}]`; создание двух групп и двух учеников → `200`; дубликат наименования в другом регистре → `400`; «без группы» → `400`; неизвестный и повторный `group_ids` → `400`; пустая фамилия → `400`; дерево без поиска — «Без группы», затем группа с учеником, затем пустая группа; поиск «елкин» нашёл «Ёлкин» только в «Без группы»; поиск по наименованию группы → `[]`; `search` 201 символ → `400`; замена состава группы → `200`, ученик выведен в двух секциях; удаление ученика → `200`, повторное удаление и карточка → `404`, удалённый ученик в `student_ids` → `400`; удаление группы → `200`, карточка → `404`; наименование удалённой группы занято повторно → `200`; дерево после удалений — группа с учеником раньше пустой; неверный UUID в пути → `400`; `PUT` → `400`.
- БД (`docker exec teachloom-db psql`, без вывода DSN): после сценария удалённые строки остались — `students` 1 с `is_deleted = true` и 1 активный, `student_groups` 1 удалённая и 2 активные, `student_group_members` 2 удалённые связи (обе связи удалённого ученика) и 1 активная. Затем smoke-данные мягко удалены через API: активных строк 0/0/0, дерево снова только с пустой «Без группы».

**Пересборка контейнера frontend — блокер окружения, задача 6.3 не отмечена.** `make fe-build` дважды → exit 2: шаг `RUN npm run build` не смог подключиться к сети по умолчанию (`adding interface … to bridge docker0 failed: Device does not exist`; `ip link show docker0` → устройства нет). Чинить мост — значит перезапускать Docker-демон вместе с общими сервисами, а правила smoke это запрещают. `make fe` → exit 0, но работает прежний контейнер (`Running`, без пересоздания). Обходной путь — сборка того же образа `teachloom-frontend:latest` с тем же `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8400` через `docker build --network host`, затем `make fe`. Она запущена, но на момент записи `npm ci` в образе шёл больше 4 минут из-за медленного доступа к npm-реестру (около 180 КБ/с) и не завершился; результат не проверен. Router: восстановить `docker0` (перезапуск Docker), затем `make fe-build && make fe` и `curl http://127.0.0.1:3400/students` → 200.

**Отклонения от design (требования не менялись)**
1. Frontend: кроме хуков из D8 добавлены `useStudentGroupEditor` (данные модалки группы) и `useGroupMembers` (локальный состав, поиск и перенос), а модалки получили компонент `GroupMembersEditor`; хукам модалок добавлен параметр `enabled`, чтобы закрытая модалка не делала запросов.
2. Кнопки открытия группы и ученика — `Button type="link"`; число учеников секции — вторичный текст рядом с наименованием.
3. `aria-label` стрелок в составе включает ФИО («Добавить в группу: Петров Пётр»), чтобы кнопки разных учеников различались.
4. Пока дерево перезапрашивается, таблица показывает прежние строки со спиннером, а не пустое состояние.

**Риски и что не проверялось**
- Правило поиска реализовано дважды (Python и TypeScript); совпадение закреплено одинаковыми примерами в тестах обеих сторон.
- Нативный DnD недоступен с клавиатуры и на сенсорных экранах — для этого есть кнопки-стрелки.
- `npm run test:e2e` и ручная проверка экрана в браузере не запускались; UI проверен Vitest-тестами.
- sha256 после работы: `Makefile` `90a58342…2615`, `services/backend/Makefile` `e5ad6642…cee594` — совпадают с baseline.

**Дозавершение 6.3 — 2026-12-21 (по запросу router)**
- Способ пересборки: из-за отсутствия `docker0` образ собран не через `make fe-build`, а напрямую с сетью хоста, затем поднят штатным `make fe`:
  - `docker build --network host --build-arg NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8400 -f services/frontend/Dockerfile -t teachloom-frontend:latest services/frontend` → exit 0 (образ `sha256:9243c275…`, создан 2026-12-21T18:02:48+03:00);
  - `make fe` → exit 0 (`teachloom-frontend-service` Recreated/Started в 18:02:50 МСК); `docker inspect` — контейнер запущен из образа `sha256:9243c275…`, в `.next/server/app` есть `students*`.
- `curl -o /dev/null -w '%{http_code}' http://127.0.0.1:3400/students` → `200` (exit 0); `http://127.0.0.1:3400/` → `200` (exit 0).
- `make fe-build` в текущем окружении падает (exit 2, `adding interface … to bridge docker0 failed: Device does not exist`; `ip link show docker0` — устройства нет). Это ограничение окружения хоста, а не кода или Dockerfile; Docker не перезапускался, Makefile не менялись. Задача 6.3 отмечена `[x]`.

### Проход 2 — 2026-12-21

**Статус:** задачи 7.1–7.4 `tasks.md` выполнены и отмечены `[x]`; неотмеченных задач нет. `openspec validate 012-listeners --strict` → exit 0. HEAD `dc97732`, архивации, sync specs, commit, tag и ветки не было. sha256 обоих Makefile совпадают с baseline.

**Backend (7.1)**
- `Student.last_name`: по умолчанию `""`, длина 0..100, `detail` «Фамилия не должна превышать 100 символов»; `StudentWriteRequest.last_name = ""`. Схема БД и миграция не менялись.
- `student_order_key` — кортеж непустых частей ФИО (фамилия, имя, отчество) и `id`; используется в `GET /students`, дереве и `student_ids`. Описания полей DTO обновлены.
- Тесты: Entity (пустая фамилия → `""`, 101 символ → `400`, пустое имя → `400`), сервис (порядок «Белов», «Мария», «Яковлев» в списке и дереве), API (`POST` с `first_name` и `group_ids` → `200`, `last_name = ""`; порядок в `GET /students`, дереве и `student_ids`; без `first_name` → `400`).
- `make format` → 0, `make lint` → 0, `make test` → 0 (434 passed, coverage 99.26%), `uv run basedpyright` → 0.

**Frontend (7.2, 7.3)**
- Zod: фамилия без `min(1)`; в форме «Фамилия» без отметки обязательности. `formatStudentName` пропускает пустую фамилию: «Мария И.», «Мария».
- `StudentsTable`: `showHeader={false}`; кнопок-ссылок нет; строка группы — «Наименование (N)» (наименование полужирным, счётчик вторичным цветом), «Без группы» оформлена так же; ученик — обычный текст с отступом 24 px. Кликабельные строки (`onRow`): класс `students-row--clickable`, `cursor: pointer`, подсветка `controlItemBgHover`, `focus-visible` outline, `role="button"`, `tabIndex=0`, Enter и пробел (только когда фокус на самой строке). «Без группы» — без роли, `tabIndex` и указателя.
- Vitest: нет `thead`/columnheader/«ФИО», тексты строк групп «Без группы (1)»…«Пустая (0)», в строках нет `button`/`a`, клик по ячейке ученика и группы, Enter на группе и пробел на ученике открывают модалки, «Без группы» не кликабельна; создание ученика только с именем → `POST` с `last_name: ""`; форматирование без фамилии.
- `npm run lint` → 0, `npm run typecheck` → 0, `npm test` → 0 (237 passed), `npm run build` → 0.

**Контейнер frontend:** `make fe-build` → exit 2 (нет `docker0`, как в проходе 1); `docker build --network host --build-arg NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8400 -f services/frontend/Dockerfile -t teachloom-frontend:latest services/frontend` → 0; `make fe` → 0. Контейнер запущен из нового образа `sha256:5c4be72a…` (создан 18:34 МСК). `GET :3400/`, `/students`, `/login` → `200`.

**Smoke (API `127.0.0.1:8400`, backend с `--reload` по смонтированному `src`, вход dev-паролем, cookie во временном файле, затем очищен):** `POST /students` с `first_name` и `group_ids` → `200`, `last_name = ""`; пустое имя → `400`; порядок в дереве — «Белов Иван», «Мария», «Яковлев Пётр»; `student_ids` группы в том же порядке. Тестовые данные мягко удалены (`DELETE` → `200` ×4).

**Playwright (разовый `node -e`, headless Chromium):** шапки и «ФИО» нет; строка группы «Smoke UI (2)», `role=button`, `cursor: pointer`; «Без группы (0)» без роли, `cursor: auto`; ученик «Мария И.», `font-weight: 400`; наименование группы — 600; кнопок и ссылок в строках 0; клик по строке ученика и по строке группы, Enter на строке группы открывают модалки. Данные мягко удалены.

**Отклонения и риски**
- `role="button"` на `<tr>` меняет семантику строки таблицы для скринридеров (так задано design D9); имя кнопки — текст строки, например «Группа А (1)».
- Замечания quality_gate прохода 1 (access log с `search`, общие функции в `student_service.py`, `Folder`) не затрагивались.

## Quality_gate

### Проход 1 — 2026-12-21

**Решение: PASS.** Блокирующих дефектов нет. Ниже — собственные проверки gate (18:05–18:20 МСК); отчёт backend доказательством не считался.

**Baseline и write scope**
- HEAD `dc97732`; sha256 `Makefile` `90a58342…2615`, `services/backend/Makefile` `e5ad6642…cee594` — совпадают с baseline.
- Изменённые и новые пути (73) — только в write scope backend из handoff planner, плюс артефакты planner в `openspec/changes/012-listeners/**` и этот бриф. `docs/tasks/012_listeners.md` не изменён. Хэши всех 73 файлов до и после проверок gate одинаковы.

**Команды (выполнены gate)**

| Команда | Exit | Результат |
|---|---|---|
| `services/backend`: `make format` | 0 | ruff: `134 files left unchanged`; хэши файлов и `git diff` до/после совпадают |
| `services/backend`: `make lint` | 0 | mypy: no issues in 134 source files; flake8 без замечаний |
| `services/backend`: `make test` | 0 | 432 passed; coverage всего `src` 99.26% (порог 90% в `addopts`, `omit` нет); новые модули — 100% |
| то же без сети и с пустым окружением (`unshare -rn env -i … pytest -m "not infrastructure"`) | 0 | 432 passed, 99.26%; `.env` отключён в `tests/conftest.py` |
| `services/backend`: `uv run basedpyright` | 0 | 0 errors, 0 warnings |
| `services/frontend`: `npm run lint` / `npm run typecheck` | 0 / 0 | без замечаний |
| `services/frontend`: `npm test` | 0 | 35 файлов, 235 тестов |
| `services/frontend`: `npm run build` | 0 | `/students` собран статически |
| `openspec validate 012-listeners --strict` | 0 | `Change '012-listeners' is valid` |

**Код против design и delta specs**
- БД: модели и миграция `20261221_0005` совпадают и с живой БД (`pg_indexes`, `pg_constraint`): FK членства `ON DELETE RESTRICT`; `uq_student_groups_lower_name` по `lower(name)` и `uq_student_group_members_group_id_student_id` с `WHERE (is_deleted = false)`; `ix_student_group_members_student_id`; `String(len)`, без `CheckConstraint`; таблицы зарегистрированы в `models/__init__.py`.
- Мягкое удаление: все чтения сервисов идут через `*_active`; связи дополнительно фильтруются по активным ученику и группе. Базовые `get_by_id`/`get_all` сервисы учеников не вызывают. Замена состава мягко удаляет лишние связи и вставляет недостающие новыми строками.
- Архитектура: бизнес-логика только в `StudentService`/`StudentGroupService`; сервисы импортируют только `core.protocols.repositories`, без `.session`/`.commit()`; SQL только в `*_repository.py`; именование `*Protocol`/`*Service`/`*_repository.py`/`*_protocol.py` соблюдено; DTO разделены по ресурсам (`students.py`, `student_groups.py`); проекций, новых исключений и лишних зависимостей маршрутов нет; роутеры тонкие, `Annotated[..., Depends(...)]` прямо в параметрах; фабрики репозиториев — `Depends(get_session, scope="function")`; `/tree` объявлен до `/{student_id}`.
- Описания Pydantic: у всех новых Entity и API-схем есть русский docstring и `Field(default=…, description=…)`. В `core/entities/base.py` новых моделей нет, добавлена только функция `strip_text_field` с docstring.
- Frontend: в фиче ровно `app/ui/hooks/services`; HTTP только в `services` через `apiFetch`; Zod-схемы с `satisfies z.ZodType<Dto>`; типы без исполняемого кода; `resolveSelectedKeys` выбирает пункт по маршруту.

**Smoke (живое окружение, 18:11–18:20 МСК)**
- Адрес backend — `docker compose … port backend-service 8000` → `0.0.0.0:8400`. `GET /health` → `200 {"status":"ok"}`. Миграция в БД — `alembic_version = 20261221_0005`; gate её не перезапускал.
- Без cookie `GET /students/tree` и `GET /student-groups` → `401` со строковым `detail`. Вход — документированный dev-пароль (`PLAYWRIGHT_TEACHER_PASSWORD` по умолчанию); cookie только в переменной процесса, в вывод не попадала.
- Сценарии `curl` на синтетических ФИО (все коды и тела соответствуют spec):
  - пустое дерево: `[{"group_id":null,"name":"Без группы","students":[]}]`;
  - обрезка пробелов, `middle_name = ""`, порядок `group_ids` и `student_ids` в карточках;
  - дерево: «Без группы», затем две группы с учениками по наименованию, затем пустая; ученик выводится в двух секциях;
  - поиск: `елкинкью` находит «Ёлкинкью» только в «Без группы»; `ивановкью ив` и поиск по отчеству — только секции этого ученика, без «Без группы»; наименование группы (`вега`) → `[]`; нет совпадений → `[]`; пробельный `search` — полное дерево; 201 символ → `400`, 200 символов → `200`;
  - `400`: дубликат наименования (другой регистр и «ё»), «без ГРУППЫ», повтор и неизвестный `group_ids`, пустая фамилия, отсутствующее поле, не-JSON, не-UUID в пути (без `422`); смена регистра собственного наименования → `200`; `PUT`/`PATCH` → `400`;
  - `404`: неизвестные ученик и группа;
  - повторное добавление после исключения: в БД для пары 1 удалённая и 1 активная строка;
  - удаление ученика → `200`; повторный `DELETE`, `GET` и `POST` по его UUID → `404`; его UUID в `student_ids` → `400`; в БД у ученика `is_deleted = true` и `deleted_at`, у его связей 3 удалённые и 0 активных;
  - удаление группы → `200`; повтор и `GET` → `404`; её UUID в `group_ids` → `400`; ученики группы активны и перешли в «Без группы»; наименование удалённой группы занимается снова → `200`; связи группы: 4 удалённые, 0 активных.
- БД, транзакции с `ROLLBACK`: физический `DELETE` ученика со связями отклонён FK `RESTRICT`; вторая активная пара отклонена `uq_student_group_members_group_id_student_id`; второе активное наименование в другом регистре отклонено `uq_student_groups_lower_name`.
- OpenAPI живого сервиса: `/students`, `/students/tree`, `/students/{student_id}`, `/student-groups`, `/student-groups/{group_id}` — только `get`/`post`/`delete`; у каждой операции `400/401/404/500`; `422` нет нигде.
- Логи backend за время smoke: ФИО в открытом виде не найдены; `detail` ФИО и UUID не содержит.
- Уборка: все тестовые ученики и группы мягко удалены через API (`DELETE` → `200`). Активных строк 0/0/0, дерево — только пустая «Без группы». Удалённые строки остались в БД.

**Frontend-контейнер и браузер**
- Контейнер `teachloom-frontend-service` запущен из образа `sha256:9243c275…` (создан 18:02:48). Последнее изменение исходников frontend — 17:51:46, то есть раньше сборки. В `.next/static` контейнера есть строки текущего кода («Ученики останутся в базе», «Исключить из группы», «Ученики не найдены», `/students/tree`) и `127.0.0.1:8400`. `GET :3400/`, `/students`, `/login` → `200`.
- Обходная сборка `docker build --network host` использует тот же контекст, `Dockerfile`, build-arg `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8400` и тег `teachloom-frontend:latest`, что и `make fe-build`; отличается только сеть шагов `RUN`. Как доказательство пересборки этого достаточно. `make fe-build` gate не запускал: известное ограничение хоста (нет `docker0`).
- Playwright (headless Chromium, разовый `node -e`, пароль в окружении процесса):
  - меню: «Проекты», «Ученики» по порядку; на `/students` выделены «Ученики», после клика «Проекты» — `/` и «Проекты»;
  - таблица: одна колонка «ФИО», колонки «Действия» нет; у строк учеников отступ 24 px;
  - «Без группы» не кнопка, клик по ней не открывает модалку;
  - «Добавить» → «Ученик»/«Группа»: в режиме создания «Удалить» нет;
  - модалка ученика: «Удалить» есть; подтверждение «…Он будет исключён из всех групп»; после «Отмена» модалка открыта, запроса нет;
  - модалка группы: «В группе (0)»/«Не в группе (2)»; стрелка → 1/1; DnD → 2/0; общий поиск «елкин» фильтрует обе панели, числа полные; подтверждение «…Ученики останутся в базе»;
  - поиск без совпадений — «Ученики не найдены»; «Сбросить» очищает поле и снова неактивна;
  - при отменах изменяющих запросов к API нет. Единственная ошибка консоли — ожидаемый `401` проверки статуса до входа.

**Замечания (не блокируют)**
1. Наблюдаемое: `GET /students/tree?search=…` — поисковая строка (фрагменты ФИО) попадает в access log uvicorn в URL-кодированном виде, например `GET /students/tree?search=%D0%B5%D0%BB…`. Ожидаемое: design указывает «не логировать тела запросов и ФИО», но сам задаёт `search` query-параметром GET, а стандартный access log пишет query string (так же, как у фильтров проектов). Владелец — planner: решить, принять риск или менять транспорт поиска либо формат access log. Не блокирует: контракт D3/D6 выполнен буквально.
2. Наблюдаемое: `core/services/student_group_service.py` импортирует из `.student_service` модульные функции `fold_text`, `ensure_unique_ids`, `student_order_key`, `group_order_key` и константу `UNGROUPED_NAME`. Ожидаемое: допустимо (импорт внутри пакета, фасада и смешения ресурсов нет); при росте числа общих правил — вынести их отдельно. Владелец — backend. Не блокирует.
3. Наблюдаемое: `core/entities/folder.py` по-прежнему дублирует логику обрезки и проверки длины, хотя в `core/entities/base.py` появилась общая `strip_text_field`. Ожидаемое: перевести `Folder` на общую функцию отдельной задачей. Владелец — backend. Не блокирует: изменение `Folder` вне scope задачи.

**Не проверялось**
- `make fe-build` и `alembic upgrade/downgrade` на живой БД: первое ломается на хосте без `docker0`, второе меняет общую БД. Цикл upgrade/downgrade/upgrade есть в smoke backend (со слов исполнителя); gate проверил только текущую ревизию и схему.
- `npm run test:e2e` целиком: вместо него — точечная проверка экрана в Playwright (см. выше).
- Содержимое `.env` не читалось. Docker и общие сервисы не перезапускались. Архивации, sync specs, commit, tag и релиза не было.

### Проход 2 — 2026-12-21, 19:11–19:14 МСК

**Решение: PASS по 7.1–7.4.** Блокирующих дефектов не обнаружено. HEAD `dc97732`, sha256 обоих Makefile и чужого `.gitignore` не изменились. `git diff --check` без `.gitignore` и `openspec validate 012-listeners --strict` → 0.

- Независимо сверены Entity, DTO, сортировка списка, дерева и `student_ids` по непустым частям ФИО; `group_ids` сортируются по группам. Уточнения Backend в отчёте и `docs/instructions/backend.md:405` учтены: фамилия `0..100`, по умолчанию `""`. Проверены инструкции UI и CHANGELOG.
- Backend: `uv run ruff check .`, `uv run ruff format --check .`, `sh scripts/check-format-excludes.sh` вместо изменяющего файлы `make format` → 0 каждый; `make lint`, `make test` (434 passed, весь `src` 99.26%), `uv run basedpyright` → 0 каждый.
- Живой API (`docker ps`, `127.0.0.1:8400`, `curl` и консольный `httpx2`, exit 0): health и вход → 200. В отличие от теста с `group_ids`, отправлено строго `POST /students` с `{"first_name":"Мария"}` → 200, `last_name = ""`, в карточке `group_ids = []`. В OpenAPI обязателен только `first_name`, у маршрутов учеников и групп нет 422. Пустое имя → 400, только строковый `detail`. Список и дерево → 200, порядок тестовых записей «Белов Иван», «Мария», «Яковлев Пётр». Мягкая очистка: DELETE ×3 → 200, GET карточек ×3 → 404.
- Frontend: по коду и Vitest проверены необязательная фамилия, формат ФИО, отсутствие шапки, оформление и счётчики, клик по строке, Enter/пробел и неактивная «Без группы». `npm run lint`, `npm run typecheck`, `npm run build` → 0 каждый. `npm test` сначала → 1 (236/237, имя сбоя не попало в краткий вывод), повтор без правок → 0 (237/237, 35 файлов). Риск: единичный сбой не воспроизведён. `docker inspect` подтвердил запущенный образ `5c4be72a…`, `curl` на `:3400/students` → 200. Пересборку и Playwright исполнителя не повторял.
- Передача router. PASS не разрешает архивацию или релиз.
