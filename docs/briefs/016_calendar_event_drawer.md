## Router

### Итог

Запущено планирование Drawer и комментариев занятий.

### Журнал

Baseline: aa4a1aca8bac800bac0f7c29d21023a506121a9e. Существующие правки проектных инструкций сохраняются.

## Handoff

- role — backend по agents/backend.md, включая UI, затем quality_gate.
- task — docs/tasks/016_calendar_event_drawer.md целиком.
- profile — QG-FULL, миграция и публичная схема API.
- write_scope — services/backend/{src,tests} только занятия, миграция, DI, контракты и связанные тесты.
  services/frontend/src/{features/schedule,types/api/calendarEvents.ts,types/ui/schedule.ts}, связанные фикстуры, services/frontend/e2e/schedule.spec.ts.
  README.md (только обзор календаря), docs/instructions/{backend,frontend,smoke}.md, docs/CHANGELOG.md «Не выпущено», своя секция brief.
- read_scope — задача, Итог Planner, правила роли, .agents/skills/{backend,frontend}/SKILL.md, docs/instructions/frontend.md (расписание, шаблоны, статусы).
  От services/backend/src — api/calendar_events.py, core/{entities/calendar_event.py,schemas/api/calendar_events.py,services/calendar_event_service.py},
  models/calendar_events.py, repositories/calendar_event_repository.py, core/protocols/repositories/calendar_event_repository_protocol.py,
  depends/services.py (calendar_event), migration/versions/*0008*, core/services/calendar_template_service.py (создание), tests/{api,unit}/test_calendar*.
  От services/frontend/src/features/schedule — ui/{ScheduleScreen,WeekCalendar,CalendarEventFormModal,ScheduleTemplatesScreen}.tsx, ui/schedule.css,
  hooks/{useEventEditor,useEventInteractions,useWeekEvents}.ts, services/{calendarEvents,scheduleWeek}.ts, соседние тесты, типы и E2E из scope.
- skip — OpenSpec, прочие фичи, секреты, полные brief и diff вне scope. Makefile только чтение.
- acceptance — правый Drawer создания и просмотра /schedule, статус по настройкам и многострочный комментарий с очисткой, атомарное сохранение.
  Проверить 2047/2048, переносы, preview и полный hover, повторное открытие, отмену и ошибки, сохранность при ПКМ/переносе.
  Старые записи и занятия из шаблонов без комментария, шаблоны без изменений. API и пример по задаче.
- verify — services/backend: make format && make lint && make test && uv run basedpyright, coverage >=90%, проверить diff.
  services/frontend: npm run lint && npm run typecheck && npm test && npm run build.
  Корень: make be, make fe-build && make fe, проверить порты compose, Alembic head, /health и полный smoke по docs/instructions/smoke.md.
  services/frontend: npm run test:e2e -- e2e/schedule.spec.ts e2e/scheduleTemplates.spec.ts. Зафиксировать фактические результаты.
- baseline — aa4a1aca8bac800bac0f7c29d21023a506121a9e, исходные правки инструкций, .gitignore, README и brief сохранять.
  SHA256 Makefile 90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615
  services/backend/Makefile e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594

## Planner

### Итог

25.12.2026, проход 1. Готово для backend. Выбран QG-FULL. Drawer только на /schedule, форма шаблонов остаётся.
CalendarEventService владеет созданием и изменениями. Для /details достаточно существующей DI статуса и нового DTO пары полей в core.schemas.api.
Для создания добавить зависимость настроек при выборе статуса, переиспользовать проверку и порядок блокировок воркспейсы → настройки.
Обновлять активное занятие через протокол и SQL репозитория. Сидирование и отдельный GET не нужны.

### Журнал

25.12.2026, проход 1. Собственная сверка.
- git rev-parse HEAD → 0 → совпадает с baseline.
- git status --short → 0 → изменены .agents/skills/{completion,frontend,project-pipeline,smoke}/SKILL.md, .gitignore, AGENTS.md, README.md, agents/{backend,frontend,planner,quality_gate,router}.md, docs/briefs/EXAMPLE.md, docs/instructions/agents.md. Не отслеживаются .agents/skills/{backend,quality-gate}/, .claude/skills/{backend,quality-gate}/ и brief 016.
- sha256sum Makefile services/backend/Makefile → 0 → обе суммы совпали с handoff.

## Backend

### Итог

25.12.2026, проход 1. На /schedule создание и просмотр занятия открываются в правом Drawer. Статус и комментарий сохраняются одной операцией. Комментарий выводится одной строкой на карточке и со всеми переносами в подсказке. Для шаблонов общие поля формы используются в прежнем Modal.

Миграция `20261225_0009` добавляет nullable `calendar_events.comment`. Новый маршрут `POST /calendar-events/{event_id}/details` атомарно меняет пару полей. Пустая строка становится `null`. Клиент и сервер считают кодовые точки Unicode, нулевой символ отклоняется из-за ограничения PostgreSQL. После успешного сохранения UI перечитывает неделю.

### Журнал

- Backend. `make format && make lint && make test && uv run basedpyright` → 0. 722 теста, coverage 99,32%, basedpyright 0 ошибок, предупреждений и сообщений. Проверены обратимость миграции, схема и авторизация API, атомарность и комментарий после изменения времени и применения шаблона.
- Frontend. `npm run lint && npm run typecheck && npm test && npm run build` → 0. 369 тестов в 50 файлах. Покрыты сброс черновика, ошибки API, граница длины и рендер карточки.
- Compose. `make be`, `make be-build && make be-migrate && make be`, `make fe-build && make fe` → 0. Бэкенд на 8400, фронтенд на 3400, presentations-nginx на 8480. Alembic обновил `20261222_0008` до `20261225_0009`, версия подтверждена в БД. Повторный контейнер миграции → 0. `GET /health` → 200, неизвестный путь → 404, `PUT /health` → 400, главная frontend → 200.
- Presentations smoke. `nginx -t` → 0, heartbeat JS → 200, служебные пути → 404. Сессия преподавателя открыла 9 корней проектов и 9 HTML с единственной вставкой heartbeat перед закрывающим тегом. У 10 свежих ссылок вход → 200, BYPASS и cookie, ассет → MISS/HIT. У 10 пар пингов → 200/200, cookie только на первом, в статистике по одной сессии с двумя пингами. Статистика → 200/401/400, GET ping → 403, отзыв и повтор → 200/404, проверка отозванной ссылки → 401. Chromium загрузил heartbeat и зарегистрировал минимум два пинга, серия из 45 запросов дала 429. Временные ссылки отозваны.
- `npm run test:e2e -- e2e/schedule.spec.ts e2e/scheduleTemplates.spec.ts` → 0, 5 сценариев. Новый сценарий проверяет создание, отмену, подсказку, изменение и очистку комментария, границы 2047/2048, ПКМ и DnD. Первый прогон выявил, что во время анимации закрытия Drawer маска перехватывает координатное перетаскивание в тесте вечернего занятия. Перед DnD тест ждёт ухода маски и прокручивает сетку.
- Полный `npm run test:e2e` → 0, 9 сценариев за 56,9 с. После правки теста повторные frontend lint и typecheck → 0.
- Scope. HEAD `aa4a1aca8bac800bac0f7c29d21023a506121a9e`. Оба SHA256 Makefile совпали с baseline. `git diff --check` по отслеживаемым файлам задачи → 0. Общая проверка сообщает семь исходных пустых строк в конце файлов вне scope.

### Проход 2

В компактной карточке участник и анонс делят вторую строку. У времени и плашки статуса остаётся первая. Высота карточки /schedule ограничена снизу 34 px, чтобы обе строки помещались с рамкой и отступами FullCalendar. Обычные карточки показывают комментарий отдельной строкой. Полный комментарий доступен в подсказке, полное имя участника — в Drawer.

- `make fe-build && make fe` → 0. Compose публикует frontend на 3400, `GET /` после готовности → 200.
- Прицельный Chromium E2E → 1/1. При 940 × 720 проверено, что у карточек на 15 и 30 минут время, участник, статус и строка комментария целиком попадают в видимую область. Проверена полная подсказка у 15-минутной карточки.
- Последовательный прогон `npm run lint && npm run typecheck && npm test && npm run build` → 0, 369 тестов в 50 файлах. `npm run test:e2e -- e2e/schedule.spec.ts e2e/scheduleTemplates.spec.ts` → 0, 5 сценариев за 45,7 с. Scoped `git diff --check` → 0.
- Итоговый общий `npm run test:e2e` → 0, 9 сценариев за 54,4 с.

## Quality_gate

### Итог

25.12.2026, проход 1, QG-FULL — **FAIL**. На коротком занятии строка комментария полностью обрезана. Контракт деталей, атомарное обновление и применённая миграция проверены.

25.12.2026, проход 2, QG-FULL — **PASS**. На коротких занятиях видны время, участник, статус и строка комментария. Полный комментарий читается в подсказке. Замечание прохода 1 закрыто.

### Журнал

- Собственная проверка. Chromium с развёрнутым frontend на 3400 и подменой ответов API → 0. Штатная карточка на 30 минут имеет высоту 22,44 px, видимая высота строки комментария 0 px. Для 15 минут также 0 px, для 60 минут — 15,59 px. Проверка без изменений данных.
- Собственная проверка. `GET /health` → 200. OpenAPI публикует обязательные nullable `status_id` и `comment` с `maxLength: 2047` и ответы 200/400/404/500/401. Запросы к PostgreSQL → 0, Alembic `20261225_0009`, nullable `varchar(2047)`. Контейнеры опубликованы на 3400/8400/8480.
- Собственная проверка. HEAD и хеши обоих Makefile совпадают с baseline. `git diff --check` в scope → 0. По исходникам проверены единый `UPDATE` для деталей, сохранность комментария в `/time` и `/status`, обратимость миграции и сохранение Modal для шаблонов.
- По отчёту backend и router сборки, проверки, smoke, целевой E2E 5/5 и полный E2E 9/9 прошли. E2E на часовом занятии проверяет наличие текста в DOM и CSS `text-overflow`, поэтому полностью обрезанная строка на коротком занятии остаётся незамеченной.

### Замечания

- `services/frontend/src/features/schedule/ui/WeekCalendar.tsx:173`, `services/frontend/src/features/schedule/ui/schedule.css:138` / ожидалось видимое начало комментария на карточке с сохранением времени, участника и статуса / наблюдалось полное обрезание строки комментария на 30- и 15-минутном занятиях, так как третья строка выходит за высоту карточки с `overflow: hidden` / владелец backend (UI).

### Журнал прохода 2

- Собственная проверка. Chromium на пересобранном frontend с изолированными ответами API → 0. При ширине окна 940 и 1280 px в карточках на 15 и 30 минут все четыре элемента полностью помещаются по высоте, строка анонса имеет ширину от 48 px. У часового занятия комментарий на собственной строке. Подсказка показывает полный текст с переносами, длинные слова переносятся, длинный комментарий прокручивается. HTML-подобный текст выведен буквально. Левый клик открывает Drawer с исходным текстом.
- Собственная проверка. Новый контейнер frontend на 3400, `GET /` и `GET /health` → 200. HEAD и SHA256 обоих Makefile совпадают с baseline. `git diff --check` в scope → 0. Минимальная высота карточек применяется только на /schedule. Добавленная проверка E2E измеряет видимость всех четырёх элементов в карточках на 15 и 30 минут.
- По отчёту backend. `make fe-build && make fe` → 0. `npm run lint && npm run typecheck && npm test && npm run build` → 0, 369 тестов. Целевой E2E → 5/5, итоговый общий E2E → 9/9. Проверки backend, миграции и presentations smoke из прохода 1 применимы к той же версии этих сервисов.

## Завершение

25.12.2026. По команде пользователя задача 016 архивирована отметкой в исходной постановке. Версии backend и frontend и их lock-файлы синхронизированы, запись перенесена в 0.3.1. Исходные изменения проектных правил и постановки 017–020 исключены из выпуска.

- `uv lock --check --offline` → 0, файл согласован.
- `make test` → 0, 722 теста backend, покрытие 99,32%.
- `npm run typecheck && npm test && npm run build` → 0, 369 тестов frontend и production build.
- `git diff --cached --check` → 0, состав выпуска проверен.
- Коммит выпуска `0e0039604cfb53ddafeb40596f83c6521b96d788` и аннотированный тег `0.3.1` отправлены атомарно. Удалённые main, release и разыменованный тег указывают на коммит выпуска.
- [Deploy release](https://github.com/igor-526/TeachLoom/actions/runs/51763253182) → success. Проверки, публикация образов и развёртывание прошли.
