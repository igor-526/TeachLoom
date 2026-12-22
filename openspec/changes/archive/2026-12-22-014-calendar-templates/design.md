# Design

## Context

Основа — завершённый 013 в `HEAD 0c50518`; его main specs синхронизированы (`calendar-backend`, `calendar-ui`, `frontend-navigation`). Сверенный факт 013:

- Миграция `20261222_0006` создаёт `calendar_workspaces` и `calendar_events` с мягким удалением, FK `ON DELETE RESTRICT`, частичными индексами `WHERE is_deleted = false`, `String(100)`, без `CheckConstraint`.
- `CalendarEvent` хранит воркспейс, ровно одного участника, `starts_at`/`ends_at` в UTC; правила проверяет Entity через `ClientError`.
- `CalendarWorkspaceRepositoryProtocol.lock()` — одна транзакционная `pg_advisory_xact_lock` (`CALENDAR_WORKSPACES_LOCK_KEY`). Её берут создание, переименование и удаление воркспейса и создание занятия. Изменение времени (`update_time_active`) и удаление занятия идут без неё.
- `CalendarEventRepositoryProtocol.list_active_in_range` возвращает неудалённые занятия, пересекающие `[from, to)`; базовый `bulk_create` есть у всех репозиториев. Лимит 42 суток живёт только в `CalendarEventService.list_events`.
- Сервисы принимают необязательные репозитории только нужных операций (`RuntimeError` при неполной сборке), а `depends/services.py` собирает отдельную фабрику на каждый граф (`get_calendar_event_service`, `get_calendar_event_list_service`, `get_calendar_event_create_service` и т. п.). Репозитории — `Depends(get_session, scope="function")`.
- `main.py`: `ClientError` → `400`, `NotFoundError` → `404`, `RequestValidationError` (невалидный UUID, тело, тип) → `400 «Проверьте параметры запроса»`, `405` → `400`, прочие → `500`; `422` вырезается из OpenAPI в `Application.openapi`. Новых обработчиков и исключений не нужно.
- Frontend: `features/schedule/{app,hooks,services,ui}`, `WeekCalendar` — единственный модуль с FullCalendar, заголовок дня всегда «Пн 21.12», форма занятия собирает тело 013 из даты колонки, `useScheduleUrlState` хранит `workspace` и `week`, `MainScreenLayout` выделяет «Расписание» на вложенных путях. Кросс-фичевых импортов в проекте нет.

## Goals / Non-Goals

**Goals:** отделить план от факта, переиспользовать недельную сетку и форму 013, заполнять только полностью пустые недели по актуальному состоянию воркспейса, исключить смешивание при одновременных записях.

**Non-Goals:** CRM, серии, фоновые задания, импорт из расписания, копирование шаблона целиком, история и отметки применения, связь занятий с источником, откат, синхронизация, замена занятий. Нет общей таблицы с `is_template` и фиктивными датами, нет новых пунктов меню и новых npm-зависимостей.

## Decisions

### D1. Данные и миграция `20261222_0007`

Файл `src/migration/versions/20261222_0007_calendar_templates.py`, `revision = "20261222_0007"`, `down_revision = "20261222_0006"`. Только схема, без данных и без импорта кода приложения. Откат удаляет индексы и таблицы в обратном порядке и не трогает таблицы 013.

| Таблица (модуль `models/`) | Колонки | Ограничения и индексы |
| --- | --- | --- |
| `calendar_templates` (`calendar_templates.py`) | `id` UUID PK, `name String(100) NOT NULL`, `created_at`, `updated_at` | уникальный индекс `uq_calendar_templates_lower_name` по `lower(name)` без `WHERE` |
| `calendar_template_weeks` (`calendar_template_weeks.py`) | `id`, `template_id` UUID NOT NULL, `position Integer NOT NULL`, `created_at`, `updated_at` | FK `fk_calendar_template_weeks_template_id_calendar_templates` → `calendar_templates.id ON DELETE CASCADE`; `UniqueConstraint("template_id", "position", name="uq_calendar_template_weeks_template_id_position", deferrable=True, initially="IMMEDIATE")` |
| `calendar_template_events` (`calendar_template_events.py`) | `id`, `week_id` UUID NOT NULL, `student_id` UUID NULL, `group_id` UUID NULL, `weekday SmallInteger`, `start_minute SmallInteger`, `end_minute SmallInteger` (все три NOT NULL), `created_at`, `updated_at` | FK `fk_calendar_template_events_week_id_calendar_template_weeks` → `calendar_template_weeks.id ON DELETE CASCADE`; FK `fk_calendar_template_events_student_id_students` и `fk_calendar_template_events_group_id_student_groups` `ON DELETE RESTRICT`; индекс `ix_calendar_template_events_week_id (week_id)` |

- Шаблоны — плановые данные без истории, поэтому удаляются физически (`soft_delete_columns` нет); каскад БД удаляет недели и занятия шаблона. У `calendar_events` нет ссылки на шаблоны, поэтому каскад не может затронуть реальное расписание.
- `DEFERRABLE INITIALLY IMMEDIATE` проверяет уникальность позиции в конце оператора: сдвиг (`position ± 1`) и обмен двух позиций выполняются одним `UPDATE` без временных значений.
- Время занятия шаблона — минуты от местной полуночи: `start_minute` 0..1439, `end_minute` 1..1440 (1440 — ровно следующая полночь, как допускает `isWithinOneLocalDay` 013); `weekday` по ISO: 1 — понедельник, 7 — воскресенье. Календарных дат и UTC нет.
- Строки — только `String(length)`, enum нет, доменных `CheckConstraint` в metadata нет: правила проверяют Entity и сервисы. Все три таблицы регистрируются в `models/__init__.py` (`calendar_templates_table`, `calendar_template_weeks_table`, `calendar_template_events_table`).
- Entity (`core/entities/`, экспорт из `core.entities`; у каждого класса и поля русский docstring/`Field(default=..., description=...)`):
  - `CalendarTemplate(Entity, TimeStampMixin)` — `name` (обрезка пробелов через `strip_text_field`, 1..100);
  - `CalendarTemplateWeek(Entity, TimeStampMixin)` — `template_id`, `position`;
  - `CalendarTemplateEvent(Entity, TimeStampMixin)` — `week_id`, `student_id`, `group_id`, `weekday`, `start_minute`, `end_minute`; валидатор модели: ровно один участник и корректное время; статический `check_time(weekday, start_minute, end_minute)` для изменения без повторной проверки участника (по образцу `CalendarEvent.normalize_time`).
- Новые типы нужны из-за других инвариантов, чем у `CalendarEvent` (нет воркспейса и UTC, есть неделя цикла и порядок); позиция, день, минуты и идентификаторы — скаляры, отдельных value-объектов нет.

Пределы: в шаблоне от 1 до 52 недель; применение — от 1 до 52 недель подряд. Это ограничения размера запроса и времени блокировки, а не лимит чтения 013.

### D2. Применение цикла

Запрос: `workspace_id`, `start_week` (дата понедельника `YYYY-MM-DD`), `weeks_count`, `timezone` (IANA-имя пояса браузера, `Intl.DateTimeFormat().resolvedOptions().timeZone`). Сервис выполняет строго по порядку в одной транзакции запроса:

1. Без БД: `1 <= weeks_count <= 52`; `start_week.isoweekday() == 1`; `ZoneInfo(timezone)` создаётся (`ZoneInfoNotFoundError`/`ValueError` → `400`).
2. `workspaces.lock()`, затем `workspaces.get_active(workspace_id)` → `404 «Воркспейс не найден»`.
3. `templates.get_for_update(template_id)` → `404 «Шаблон не найден»`; `weeks.list_for_template` (по позиции) и `template_events.list_for_weeks(ids)`.
4. Для смещения `i` в `0..weeks_count-1`: понедельник `start_week + 7·i` суток (календарная арифметика дат); границы недели — `datetime.combine(понедельник, 00:00, tzinfo=zone)` и такая же следующая полночь, переведённые в UTC (при переходе часов неделя длится 167 или 169 часов). Позиция шаблона — `1 + i % N`, где `N` — число недель шаблона; пропуск недели фазу не сдвигает, последний цикл может быть неполным.
5. Занятость — один вызов `events.list_active_in_range(workspace_id, начало первой недели, конец последней)`; неделя занята, если хотя бы одно неудалённое занятие этого воркспейса удовлетворяет `starts_at < конец` и `ends_at > начало`, независимо от участника (в том числе удалённого). Занятая неделя пропускается целиком и увеличивает `skipped_weeks`. Пустая неделя шаблона ничего не создаёт и не считается пропуском.
6. Для каждой свободной недели и каждого занятия её позиции: местное начало = `datetime.combine(понедельник + (weekday-1) суток, 00:00, tzinfo=zone) + timedelta(minutes=start_minute)`, окончание — так же с `end_minute` (арифметика по местным часам). Если `local.replace(fold=0).utcoffset() != local.replace(fold=1).utcoffset()` для начала или окончания, время несуществующее или неоднозначное → `400`, ничего не создаётся.
7. Собрать `student_id`/`group_id` переносимых занятий и проверить `students.get_active_by_ids`/`groups.get_active_by_ids`; хотя бы один отсутствует → `400`, ничего не создаётся. Занятия шаблона с удалёнными участниками на занятых или пустых по шаблону неделях не проверяются.
8. Создать `CalendarEvent` (Entity 013 повторно валидирует и переводит в UTC; `created_at = updated_at = now`) одним `events.bulk_create`; вернуть `{created_events, skipped_weeks}`.

Повтор заново оценивает занятость: полностью освобождённая неделя заполняется по актуальной версии шаблона. Без истории очищенная неделя неотличима от никогда не заполненной — это принятое ограничение, о нём предупреждает окно применения.

### D3. Блокировки и порядок

| Операция | Порядок блокировок |
| --- | --- |
| Применение шаблона | advisory `CALENDAR_WORKSPACES_LOCK_KEY` → строка `calendar_templates FOR UPDATE` → чтения → `INSERT calendar_events` |
| Создание занятия 013, изменения воркспейсов 013 | advisory `CALENDAR_WORKSPACES_LOCK_KEY` (без изменений) |
| Изменение времени занятия 013 (**изменение 014**) | advisory `CALENDAR_WORKSPACES_LOCK_KEY` → условный `UPDATE` занятия |
| Удаление занятия 013 | без advisory (удаление не может заполнить неделю) |
| Создание и переименование шаблона | advisory `CALENDAR_TEMPLATES_LOCK_KEY = 7_310_014_216_513_020_015` (новый, в `calendar_template_repository.py`; отличается от `CALENDAR_WORKSPACES_LOCK_KEY = 7_310_014_216_513_020_013` и `SEEDING_LOCK_KEY = 7_310_014_216_513_020_014`) → `INSERT`/`UPDATE` |
| Любое изменение недель и занятий шаблона, удаление шаблона | строка `calendar_templates FOR UPDATE` → повторное чтение недели или занятия → запись |

- Advisory-блокировка воркспейсов уже сериализует все записи расписания 013; отдельная построчная блокировка воркспейса не вводится, общий метод `lock()` остаётся без новых параметров. Два применения (к любым воркспейсам) и применение против ручного создания или переноса выполняются строго последовательно; второй видит зафиксированный результат первого (READ COMMITTED, чтение после ожидания).
- Дедлоков нет: блокировку воркспейсов берут раньше строки шаблона, а редактирование шаблона никогда не ждёт блокировку воркспейсов; advisory шаблонов берут только создание и переименование, применение её не трогает.
- После ожидания блокировки шаблона сервис повторно читает неделю или занятие: параллельное удаление каскадом даёт `404`, а не запись в удалённую строку.
- Принятый остаточный риск, как в 013: мягкое удаление ученика или группы не сериализуется с применением, занятие может создаться для участника, удалённого в ту же миллисекунду; это видно как «Ученик удалён» и не нарушает целостность.

### D4. HTTP-контракт

Все маршруты: `dependencies=[Depends(require_teacher_access)]`, `responses=UNAUTHORIZED_RESPONSE` (`401` без cookie). Только `GET`/`POST`/`DELETE`, в путях — только UUID `<resource>_id` с `Path(description=...)`. Успех — `200`. Обработанные ошибки — `400`/`404`/`500` с телом только `{"detail": "<строка>"}` без UUID и ФИО. Невалидный UUID, тело или тип поля — `400 «Проверьте параметры запроса»` существующим обработчиком `RequestValidationError`; `422` в OpenAPI нет; `PUT`/`PATCH` → `400` штатным обработчиком `405`.

| Маршрут | Тело → ответ | Ошибки | Сервис.метод | Фабрика DI |
| --- | --- | --- | --- | --- |
| `GET /calendar-templates` | → `list[CalendarTemplateCard]` по `fold_text(name)`, затем `id` | — | `CalendarTemplateService.list_templates` | `get_calendar_template_service` |
| `POST /calendar-templates` | `CalendarTemplateCreateRequest` → `CalendarTemplateCard` | 400 наименование, дубликат, число недель | `CalendarTemplateService.create_template` | `get_calendar_template_create_service` |
| `POST /calendar-templates/{template_id}` | `CalendarTemplateRenameRequest` → `CalendarTemplateCard` | 400 наименование, дубликат; 404 шаблон | `CalendarTemplateService.rename_template` | `get_calendar_template_service` |
| `DELETE /calendar-templates/{template_id}` | → `CalendarTemplateDeleteResponse` | 404 шаблон | `CalendarTemplateService.delete_template` | `get_calendar_template_service` |
| `POST /calendar-templates/{template_id}/apply` | `CalendarTemplateApplyRequest` → `CalendarTemplateApplyResponse` | 400 период, пояс, участник, время; 404 воркспейс, шаблон | `CalendarTemplateService.apply_template` | `get_calendar_template_apply_service` |
| `GET /calendar-templates/{template_id}/weeks` | → `list[CalendarTemplateWeekCard]` по позиции | 404 шаблон | `CalendarTemplateWeekService.list_weeks` | `get_calendar_template_week_service` |
| `POST /calendar-templates/{template_id}/weeks` | без тела → `CalendarTemplateWeekCard` (пустая, в конец) | 400 предел 52; 404 шаблон | `CalendarTemplateWeekService.add_week` | `get_calendar_template_week_service` |
| `POST /calendar-template-weeks/{week_id}/duplicate` | без тела → `CalendarTemplateWeekCard` (копия сразу после исходной) | 400 предел 52; 404 неделя | `CalendarTemplateWeekService.duplicate_week` | `get_calendar_template_week_content_service` |
| `POST /calendar-template-weeks/{week_id}/clear` | без тела → `CalendarTemplateWeekStatusResponse` | 404 неделя | `CalendarTemplateWeekService.clear_week` | `get_calendar_template_week_content_service` |
| `POST /calendar-template-weeks/{week_id}/swap` | `CalendarTemplateWeekSwapRequest` → `CalendarTemplateWeekStatusResponse` | 400 та же неделя, разные шаблоны; 404 неделя | `CalendarTemplateWeekService.swap_weeks` | `get_calendar_template_week_service` |
| `DELETE /calendar-template-weeks/{week_id}` | → `CalendarTemplateWeekStatusResponse` | 400 единственная неделя; 404 неделя | `CalendarTemplateWeekService.delete_week` | `get_calendar_template_week_service` |
| `GET /calendar-template-weeks/{week_id}/events` | → `list[CalendarTemplateEventCard]` по `weekday`, `start_minute`, `id` | 404 неделя | `CalendarTemplateEventService.list_events` | `get_calendar_template_event_list_service` |
| `POST /calendar-template-weeks/{week_id}/events` | `CalendarTemplateEventCreateRequest` → `CalendarTemplateEventCard` | 400 участник, день, время; 404 неделя | `CalendarTemplateEventService.create_event` | `get_calendar_template_event_create_service` |
| `POST /calendar-template-events/{event_id}/time` | `CalendarTemplateEventTimeRequest` → `CalendarTemplateEventCard` | 400 день, время; 404 занятие | `CalendarTemplateEventService.change_event_time` | `get_calendar_template_event_service` |
| `DELETE /calendar-template-events/{event_id}` | → `CalendarTemplateEventDeleteResponse` | 404 занятие | `CalendarTemplateEventService.delete_event` | `get_calendar_template_event_service` |
| `POST /calendar-events/{event_id}/time` (013) | контракт без изменений | без изменений | `CalendarEventService.change_event_time` (+ `lock()`) | **новая** `get_calendar_event_time_service` |

Модули маршрутов: `api/calendar_templates.py` (`prefix="/calendar-templates"`, тег `CalendarTemplates`), `api/calendar_template_weeks.py` (без prefix, тег `CalendarTemplateWeeks`), `api/calendar_template_events.py` (без prefix, тег `CalendarTemplateEvents`); все подключаются в `main.py`. Маршруты тонкие: `Depends` прямо в параметре + вызов сервиса, без алиасов `Annotated`, бизнес-`if` и `try/except`.

Тексты `detail` (точные):

- 404: «Шаблон не найден», «Неделя шаблона не найдена», «Занятие шаблона не найдено», «Воркспейс не найден» (константа `WORKSPACE_NOT_FOUND_DETAIL` 013).
- 400 шаблон: «Наименование шаблона должно содержать от 1 до 100 символов без пробелов по краям», «Шаблон с таким наименованием уже есть» (сравнение `fold_text` под advisory шаблонов, без учёта регистра и «ё»/«е», собственное имя исключается), «Число недель шаблона должно быть от 1 до 52».
- 400 недели: «В шаблоне не может быть больше 52 недель», «Нельзя удалить единственную неделю шаблона», «Выберите другую неделю для обмена», «Недели принадлежат разным шаблонам».
- 400 занятия шаблона: «Укажите ученика или группу», «Укажите день недели от 1 (понедельник) до 7 (воскресенье)», «Время занятия шаблона должно быть в пределах суток», «Окончание занятия должно быть позже начала», «Указан несуществующий ученик», «Указана несуществующая группа».
- 400 применение: «Число недель применения должно быть от 1 до 52», «Первая неделя должна начинаться с понедельника», «Неизвестный часовой пояс», «Время занятия шаблона не существует или неоднозначно из-за перевода часов», «В шаблоне есть занятие удалённого ученика», «В шаблоне есть занятие удалённой группы».

Порядок проверок: правила Entity/запроса без БД → блокировки → существование (`404`) → правила состава (`400`). Изменение времени занятия шаблона не перепроверяет участника (как в 013).

### D5. DTO и необходимость типов

`core/schemas/api/` — по модулю на ресурс, наследование от `BaseSchema`, без импорта других DTO-модулей и без доменной валидации (`ge`/`le`/`pattern` не ставить: правила дают `ClientError` с точным `detail`); экспорт через `core/schemas/api/__init__.py`; каждое поле — `Field(default=..., description="…")` по-русски.

- `calendar_templates.py`: `CalendarTemplateCard {id, name}`; `CalendarTemplateCreateRequest {name, weeks_count = 1}` (отдельно от переименования: у него нет числа недель); `CalendarTemplateRenameRequest {name}`; `CalendarTemplateDeleteResponse {status: "ok"}`; `CalendarTemplateApplyRequest {workspace_id: UUID, start_week: date, weeks_count: int, timezone: str}`; `CalendarTemplateApplyResponse {created_events: int, skipped_weeks: int}`. Применение — действие владельца шаблона, поэтому его DTO в модуле шаблона.
- `calendar_template_weeks.py`: `CalendarTemplateWeekCard {id, template_id, position}`; `CalendarTemplateWeekSwapRequest {other_week_id: UUID}`; `CalendarTemplateWeekStatusResponse {status: "ok"}` — общий ответ очистки, обмена и удаления недели (после них UI перечитывает список).
- `calendar_template_events.py`: `CalendarTemplateEventCard {id, week_id, student_id, group_id, weekday, start_minute, end_minute}`; `CalendarTemplateEventCreateRequest {student_id = None, group_id = None, weekday, start_minute, end_minute}`; `CalendarTemplateEventTimeRequest {weekday, start_minute, end_minute}`; `CalendarTemplateEventDeleteResponse {status: "ok"}`.

Внутренних проекций (`core/schemas/projections/`) не требуется: сервисы работают с Entity и скалярами. Новых исключений нет (только `ClientError`/`NotFoundError`). Фасадов, общих «сервисов шаблонов», модулей функций и `_queries` нет.

### D6. Протоколы, репозитории и граф зависимостей

Протоколы в `core/protocols/repositories/*_protocol.py` (наследуют `BaseRepositoryProtocol[E]`, реэкспорт из `__init__.py`), реализации в `repositories/*_repository.py` (наследуют `AbstractRepository`, весь SQL внутри), фабрики в `depends/repositories.py` с `Depends(get_session, scope="function")`:

- `CalendarTemplateRepositoryProtocol` / `CalendarTemplateRepository` / `get_calendar_template_repository`: `lock_names()` (advisory шаблонов), `get_for_update(template_id) -> CalendarTemplate | None` (`SELECT … FOR UPDATE`); базовые `get_all`, `get_by_id`, `create`, `update`, `delete`.
- `CalendarTemplateWeekRepositoryProtocol` / `CalendarTemplateWeekRepository` / `get_calendar_template_week_repository`: `list_for_template(template_id)` по позиции; `shift_positions(template_id, *, after_position, delta)` — один `UPDATE position = position + delta WHERE position > after_position`; `swap_positions(first_id, second_id)` — один `UPDATE … CASE`; базовые `get_by_id`, `create`, `bulk_create`, `delete`.
- `CalendarTemplateEventRepositoryProtocol` / `CalendarTemplateEventRepository` / `get_calendar_template_event_repository`: `list_for_week(week_id)`, `list_for_weeks(week_ids)` (порядок `weekday`, `start_minute`, `id`); `delete_for_week(week_id)`; `update_time(event_id, weekday, start_minute, end_minute) -> CalendarTemplateEvent | None` (`UPDATE … RETURNING`); базовые `get_by_id`, `create`, `bulk_create`, `delete`.
- 013 без новых методов: `lock`, `get_active`, `list_active_in_range`, `bulk_create`, `get_active_by_ids`. Обновляются только docstring `CalendarWorkspaceRepositoryProtocol.lock` и комментарий ключа (лок сериализует ещё изменение времени и применение шаблонов).

Сервисы (`core/services/*_service.py`, экспорт из `core.services`, только протоколы, без `.session`/`.commit()`), необязательные зависимости по образцу 013 через keyword-only и свойства с `RuntimeError`:

- `CalendarTemplateService(template_repository, *, week_repository=None, template_event_repository=None, workspace_repository=None, event_repository=None, student_repository=None, group_repository=None)`;
- `CalendarTemplateWeekService(template_repository, week_repository, *, template_event_repository=None)`;
- `CalendarTemplateEventService(template_event_repository, week_repository, *, template_repository=None, student_repository=None, group_repository=None)`.

Фабрики `depends/services.py` (по маршруту — ровно нужные репозитории):

| Фабрика | Репозитории |
| --- | --- |
| `get_calendar_template_service` | шаблоны |
| `get_calendar_template_create_service` | шаблоны, недели |
| `get_calendar_template_apply_service` | шаблоны, недели, занятия шаблона, воркспейсы, занятия, ученики, группы |
| `get_calendar_template_week_service` | шаблоны, недели |
| `get_calendar_template_week_content_service` | шаблоны, недели, занятия шаблона |
| `get_calendar_template_event_list_service` | занятия шаблона, недели |
| `get_calendar_template_event_service` | занятия шаблона, недели, шаблоны |
| `get_calendar_template_event_create_service` | занятия шаблона, недели, шаблоны, ученики, группы |
| `get_calendar_event_time_service` (013) | занятия, воркспейсы |

`get_calendar_event_service` (занятия) остаётся только у `DELETE /calendar-events/{event_id}`. Удаление шаблона и недели не требует репозитория занятий шаблона: строки удаляет каскад БД. `CalendarEventService` не вызывается из шаблонов: применение создаёт Entity 013 напрямую через протокол репозитория занятий в той же транзакции, без вложенного сервиса-фасада.

Алгоритмы недель под блокировкой шаблона: добавление — позиция `N+1`; копия — `shift_positions(after=p, delta=+1)`, неделя `p+1`, `bulk_create` копий занятий с новыми UUID и `week_id`; очистка — `delete_for_week`; обмен — `swap_positions`; удаление — `delete(week_id)`, затем `shift_positions(after=p, delta=-1)`. Создание шаблона: `lock_names` → проверка имени → `create` → `bulk_create` недель `1..N`.

### D7. Frontend

- Маршрут `src/app/schedule/templates/page.tsx` (`"use client"`) монтирует `@/features/schedule/app/templates/page` (`Suspense` + `ScheduleTemplatesScreen`, как `features/schedule/app/page.tsx`). Экран остаётся в фиче `schedule`: `app` содержит только файлы `page.tsx`, вложенный каталог повторяет путь маршрута; так нет кросс-фичевых импортов и копий календаря. Backend дописывает это уточнение одной строкой в `.agents/skills/frontend/SKILL.md` и `docs/instructions/frontend.md`.
- Переиспользование без копирования: `WeekCalendar` получает необязательный `formatDayTitle?: (date: Date) => string` (по умолчанию `formatDayHeader`); форма занятия получает параметры подписи дня («Дата» / «День недели», форматтер) и `save(values, date)`, общая Zod-схема `CalendarEventFormSchema` остаётся, а тело запроса собирает сервис каждой стороны (`validateCalendarEventForm` для 013, сборщик относительного занятия для шаблона); контекстное меню занятия выносится из `ScheduleScreen` в общий `ui`-компонент фичи; `useCalendarWorkspaces`, `useScheduleParticipants`, `formatEventParticipant`, `computeTimeAxisBounds`, `getWeekRange` и выбор недели переиспользуются как есть.
- Опорная неделя отображения — фиксированный понедельник 01.01.2001 только внутри сервиса шаблонов; в URL, форму и тела запросов не уходит. Сервис переводит `Date ↔ {weekday, start_minute, end_minute}`; окончание в следующую полночь → `1440`.
- Адрес: `/schedule/templates?workspace=<uuid>&week=YYYY-MM-DD&template=<uuid>&templateWeek=<n>`. `workspace`/`week` — неизменяемый исходный контекст для возврата и значений по умолчанию окна применения; `template` — выбранный шаблон (неизвестный или отсутствующий → первый в списке); `templateWeek` — позиция `1..N` (иначе 1; смена шаблона сбрасывает на 1). Возврат — ссылка на `/schedule` с исходными `workspace`/`week` (отсутствующие не добавляются), не `history.back()`; экран расписания при этом монтируется заново и перечитывает данные.
- На `/schedule` рядом с селектором воркспейса — `IconButton` «Шаблоны» (ссылка с текущими `workspace`, если он не основной, и `week`).
- Экран шаблонов (`TableViewLayout`): слева «Вернуться в расписание» и селектор шаблонов по образцу `WorkspaceSelect` («Добавить шаблон», «Изменить», «Удалить» у каждого); справа «Неделя i из N» с переходами (недоступны на краях цикла) и `IconButton` «Добавить неделю», «Дублировать неделю», «Поменять местами» (список других номеров), «Очистить неделю», «Удалить неделю» (обмен и удаление недоступны при `N = 1`), «Применить шаблон». Пустой список — `Empty` с «Создать шаблон». Окно шаблона: «Наименование» (до 100) и при создании «Число недель» (1..52, по умолчанию 1). Очистка, удаление недели и шаблона — `modal.confirm` с красной кнопкой. После копии открывается копия, после добавления — новая последняя неделя, после обмена — позиция, куда ушла текущая, после удаления — `min(i, N-1)`.
- Окно применения — единственный шаг подтверждения: «Воркспейс» (по умолчанию исходный, иначе основной), «Первая неделя» (по умолчанию исходная неделя), «Число недель» (1..52, по умолчанию `N`), «Часовой пояс» (только чтение) и текст правила: занятые хотя бы одним занятием недели пропускаются целиком, цикл начинается с недели 1 шаблона, очищенная неделя снова считается пустой. Успех: окно закрывается, `message.success` «Создано занятий: X. Пропущено занятых недель: Y.». Ошибка `400`/`404`: окно остаётся открытым с `detail` и «Занятия не созданы».
- Новые файлы: типы `src/types/api/calendarTemplates.ts`, `calendarTemplateWeeks.ts`, `calendarTemplateEvents.ts`, `src/types/ui/scheduleTemplates.ts`; сервисы `features/schedule/services/calendarTemplates.ts`, `calendarTemplateWeeks.ts`, `calendarTemplateEvents.ts` (Zod `satisfies z.ZodType<Dto>`, только `apiFetch`); хуки шаблонов в `features/schedule/hooks/`, компоненты в `features/schedule/ui/`. CSR-only, без server fetch и BFF.

## Risks / Trade-offs

- Глобальная advisory-блокировка воркспейсов сериализует применения ко всем воркспейсам и ручные переносы → приемлемо для одного преподавателя; чтение занятости одним индексированным запросом (`ix_calendar_events_workspace_id_starts_at`), пределы 52 недели ограничивают время удержания.
- Перенос занятия 013 теперь ждёт применения шаблона → ответы маршрута не меняются, задержка ограничена одной транзакцией применения.
- Очищенная неделя неотличима от незаполненной → предупреждение в окне применения, скрытой истории нет.
- Физическое удаление шаблонов необратимо → подтверждение с явным текстом; реальные занятия от шаблона не зависят.
- Пояс браузера может отличаться от пояса расписания → пояс показан в окне применения и передаётся явно; backend пояс не угадывает.

## Migration Plan

Сначала миграция `20261222_0007` и модели, затем репозитории, сервисы, маршруты, блокировка переноса 013, затем frontend. Развёртывание: `make be-migrate` до старта backend (как в 013). Откат версии: `alembic downgrade 20261222_0006` удаляет только таблицы шаблонов; созданные применением занятия остаются обычными занятиями 013.
