# Design

## Context

Мотивация — в `proposal.md`. Фактический baseline на HEAD `808b8bd` (проверен чтением кода):

- Backend: голова Alembic — `20261221_0005` (ученики). Образец ресурса с БД и мягким удалением — `012-listeners`: `soft_delete_columns()` / `SoftDeleteMixin`, методы `*_active` в репозиториях, частичные уникальные индексы `WHERE is_deleted = false`, `pg_advisory_xact_lock` с ключами `7_310_014_216_513_020_001` (папки) и `…_012` (ученики), FK `ON DELETE RESTRICT`. Образец необязательных зависимостей сервиса с отдельными фабриками — `FolderService` (`get_folder_service` / `get_folder_actions_service`). Образец вложенного и плоского путей одного ресурса — `api/project_accesses.py` (роутер без `prefix`).
- **Системы сидирования в TeachLoom нет** (только игнорируемые `seed_mock*.sql` в `services/backend/.gitignore`); пользователь выбрал штатную систему по образцу MoneyHelper (D3). Миграции выполняет отдельный контейнер `backend-migration` (`make be-migrate`) и `deploy.sh` до перезапуска backend; `backend-service` получает переменные через `env_file` `services/backend/.env`. `main.py`: `lifespan` только закрывает engine. `utils/database.py` владеет `engine`, `SessionFactory` и `get_session`. `tests/conftest.py` очищает окружение (`patch.dict(..., clear=True)`) и подменяет `create_async_engine`; `test_lifespan_closes_database` запускает `lifespan` через `with TestClient(app)`. Тестов с реальной БД (`infrastructure`) в backend нет.
- HTTP-контракт (`docs/instructions/backend.md`): изменения — только `POST`/`DELETE`, UUID в путях, успех `200`/`202`, ошибки — строковый `detail` (`400`/`401`/`404`/`500`), `422` вырезан из OpenAPI и превращается в `400` «Проверьте параметры запроса». `ClientError` из валидаторов Entity не оборачивается Pydantic и даёт `400` с собственным текстом.
- Frontend (`services/frontend/package.json`): `next@16.5.3`, `react@19.3.1`, `antd@^6.7.4` (установлена 6.7.4, зависит от `dayjs@^1.11.11`, установлена 1.11.23 транзитивно), `ConfigProvider locale={ruRU}`, локаль dayjs `ru` не подключена. Календарных библиотек нет. Слои фичи — `app`/`ui`/`hooks`/`services`; фичи друг друга не импортируют. `formatStudentName` сейчас живёт в `features/students/services/students.ts`. Каркас экранов — `TableViewLayout` (toolbar + body на всю высоту, `overflow: hidden`). Меню — `NAV_ITEMS` и `resolveSelectedKeys` в `MainScreenLayout.tsx`. В `src/test/setup.ts` уже есть заглушки `ResizeObserver` и `matchMedia`.

## Goals / Non-Goals

**Goals:**
- Хранить воркспейсы и разовые занятия с ограничениями БД и мягким удалением, основной воркспейс — штатным сидированием при старте backend.
- Дать недельный вид с переносом, изменением границ и удалением занятий, не закрывая путь к видам «день»/«месяц» и множественному выбору.

**Non-Goals:**
- Повторяющиеся занятия (серии по дню недели) и шаблоны расписания — другие задачи (решение пользователя, проход 2); здесь только разовые занятия (D2).
- Скрытие дней недели и глобальные настройки расписания — другие задачи (решения пользователя, проходы 2 и 3); неделя всегда из 7 дней (D9).
- Цвета занятий — только отмечена возможность библиотеки (D11).
- Виды «день», «месяц», множественный выбор и групповой перенос занятий — только проверена возможность в выбранной библиотеке (D11).
- Изменение ученика/группы или переноса занятия в другой воркспейс; модальное окно изменения занятия (задача требует только создания).
- Удаление занятий при удалении ученика или группы; восстановление удалённых записей; история изменений.
- Перенос занятия перетаскиванием на другую неделю или за пределы показанной оси времени.
- Клавиатурный DnD, печать, экспорт/импорт (iCal), уведомления и напоминания.

## Decisions

### D1. Схема БД

| Таблица | Колонки | Ограничения |
|---|---|---|
| `calendar_workspaces` | `id`, `name String(100)`, `is_deleted`, `deleted_at`, `created_at`, `updated_at` | Частичный уникальный индекс `uq_calendar_workspaces_lower_name` по `lower(name)` `WHERE is_deleted = false` |
| `calendar_events` | `id`, `workspace_id NOT NULL`, `student_id NULL`, `group_id NULL`, `starts_at timestamptz NOT NULL`, `ends_at timestamptz NOT NULL`, `is_deleted`, `deleted_at`, `created_at`, `updated_at` | FK `workspace_id` → `calendar_workspaces.id`, `student_id` → `students.id`, `group_id` → `student_groups.id`, все `ON DELETE RESTRICT`; частичный индекс `ix_calendar_events_workspace_id_starts_at` по `(workspace_id, starts_at)` `WHERE is_deleted = false` |

- Колонки мягкого удаления и меток — существующие `soft_delete_columns()` / `timestamp_columns()` и миксины Entity. `RESTRICT`, как в `012`: физического удаления нет, случайный `DELETE` не должен стирать историю каскадом.
- Правило «ровно один из `student_id`/`group_id`», «`ends_at > starts_at`», «длительность ≤ 24 ч» проверяет Entity, без `CheckConstraint` в metadata (правило проекта: без доменных `CheckConstraint`).
- Уникальность наименования без различия «ё»/«е» обеспечивает сервис (как у групп `012`); индекс по `lower(name)` — защита БД от гонок поверх блокировки.
- Индекс `(workspace_id, starts_at)` обслуживает единственный запрос чтения — занятия воркспейса за интервал. Индексы по `student_id`/`group_id` не создаются: запросов по ним нет, физических удалений нет.

### D2. Разовые занятия, а не серии

Занятие — разовая запись с абсолютными `starts_at`/`ends_at`. Причины: задача требует «выбор недели» (разные недели — разное содержимое) и создания через «+» в заголовке конкретного дня; перенос перетаскиванием меняет одно занятие. Альтернатива — серии по дню недели (`weekday`, `start_time`, `end_time`) с исключениями для отдельных недель — требует модели исключений, вопроса «изменить это или все» при каждом DnD и правил часового пояса для локального времени серии; это отдельная задача. Будущая серия добавится таблицей серий и необязательной ссылкой `series_id` у занятия без изменения текущего контракта. Пользователь подтвердил (проход 2): только разовые занятия; повторы и шаблоны — другие задачи.

### D3. Основной воркспейс: сидирование как инфраструктурная утилита

Проход 5 уточняет решение прохода 2: сохраняем поведение запуска по образцу MoneyHelper, но для одного источника не нужны реестр, фабрики и классы описания сидов. Данные не переносятся в миграцию.

- `main.py`: в `lifespan` до `yield` при `settings.seeding_enabled` вызвать `await run_seeding()` из `utils/seeding.py`. Сохранить `SEEDING_ENABLED=true` по умолчанию, отключение в тестах и существующее закрытие engine. Без DI и нового сервиса.
- `utils/seeding.py`: открыть одну сессию существующей `SessionFactory` и одну транзакцию `session.begin()` на весь запуск. До записи вызвать `acquire_seeding_lock(session)`, затем прочитать `seeds/calendar_workspaces.json` и передать проверенные сущности в `CalendarWorkspaceRepository(session).upsert_many(...)`. Ошибка чтения, проверки или записи откатывает транзакцию и прерывает старт. Без собственного `commit` в репозитории.
- JSON — массив с записью `{"id": "0c0a1e4d-2026-4c13-8013-000000000001", "name": "Основной"}`. Проверить явный строковый UUID до `CalendarWorkspace.model_validate` и совпадение с `entity.id` после него. В `seeds` оставить данные и пустой инициализатор пакета, убрать Python-описание источника.
- В `repositories/seeding_lock_repository.py` оставить ключ `7_310_014_216_513_020_014` и функцию `acquire_seeding_lock(session)` с `pg_advisory_xact_lock` без класса и протокола. Это не ресурс. Блокировка действует до конца транзакции, отлична от блокировки воркспейсов `…_013`. Весь SQL остаётся в репозиториях.
- `AbstractRepository.upsert_many(items: Sequence[E])` наследуется без переопределения. Пустой список — без SQL. Пакетный PostgreSQL `INSERT … ON CONFLICT (id) DO UPDATE` строится по полям сущности и колонкам `self.table`, без привязки к воркспейсам. Не обновлять `id` и `created_at`, сравнивать изменяемые данные с учётом `NULL`, исключить метки создания и обновления из сравнения. Обновлять `updated_at` только при реальном изменении, если колонка есть. При наличии полей мягкого удаления восстанавливать строку (`is_deleted=false`, `deleted_at=NULL`). Не перезаписывать неизменённые строки и не удалять отсутствующие в JSON.
- Удалить `UpsertRepositoryProtocol`, `SeedingLockRepositoryProtocol`, их импорты и реэкспорты. Ни `BaseRepositoryProtocol`, ни протоколы ресурсов, ни сервисные фейки не получают методов для сидирования. Ядро не зависит от утилиты; контракты маршрутов и их зависимости прежние.
- Константы `MAIN_WORKSPACE_ID`/`MAIN_WORKSPACE_NAME` остаются в `core/services/calendar_workspace_service.py` (защита по UUID — правило сервиса). `seeds` не импортирует сервис, сервис не импортирует `seeds`; совпадение закрепляет unit-тест: `seeds/calendar_workspaces.json` содержит ровно одну запись, её `id` и `name` равны константам.
- Миграция `20261222_0006` данных не вставляет — только схема. Порядок «миграции до старта» уже обеспечен без изменений: `make be-migrate` перед `make be` (README, `docs/instructions/backend.md`), `deploy.sh` выполняет `alembic upgrade head` до перезапуска контейнеров и проверяет `/health`. Makefile, compose (переменная приходит через существующий `env_file`, секция `environment:` не нужна) и Dockerfile не меняются. `uvicorn --reload` в dev повторяет `lifespan` при каждом перезапуске — безопасно благодаря идемпотентности.
- Отвергнуто: строка в данных миграции (пользователь выбрал штатное сидирование; данные расходились бы с JSON будущих сидов); отдельная команда или контейнер сидирования (новая цель read-only Makefile и правка compose); создание основного воркспейса в сервисе при первом `GET` (запись при чтении, гонки, сервис без владения транзакцией).

### D4. Время и часовой пояс

- Хранение — `timestamptz`, Entity нормализует в UTC (`astimezone(UTC)`), ответ — ISO 8601 с `Z` (как `created_at` у папок).
- Вход — ISO 8601 **с** часовым поясом; наивное время → `ClientError` «Укажите время с часовым поясом». Так backend не угадывает пояс преподавателя.
- Границы недели и «день колонки» считает frontend в часовом поясе браузера: `from` — понедельник 00:00 локально, `to` — следующий понедельник 00:00 (с учётом перехода на летнее время неделя может длиться 167 или 169 часов — поэтому интервал задаётся двумя датами, а не длительностью).
- Длительность ≤ 24 часов и `ends_at > starts_at` — на backend. Правило «начало и окончание в один локальный день» — только на frontend (backend не знает пояса), DnD/resize не выходят за ось одного дня.
- Чтение за интервал — пересечение `starts_at < to AND ends_at > from`, интервал ≤ 42 суток: неделя сейчас, 6 недель сетки месяца в будущем виде.

### D5. Entity

- `CalendarWorkspace(Entity, TimeStampMixin, SoftDeleteMixin)`: `name` (обрезка, 1..100 через `strip_text_field`). Почему новый тип: новая таблица/ресурс; `StudentGroup` не подходит по смыслу и полям.
- `CalendarEvent(Entity, TimeStampMixin, SoftDeleteMixin)`: `workspace_id: UUID`, `student_id: UUID | None`, `group_id: UUID | None`, `starts_at`, `ends_at` (валидаторы пояса/UTC, `model_validator(mode="after")` на «ровно один участник», порядок и длительность). Почему новый тип: новая таблица; правило участника и интервала — доменная валидация данных, её место в Entity.
- Интервал запроса `from`/`to` — два скаляра `datetime` параметров маршрута, без типа-проекции: используется одной операцией.

### D6. API, DTO и сервис-владелец каждого маршрута

DTO — по модулю ресурса: `core/schemas/api/calendar_workspaces.py` и `core/schemas/api/calendar_events.py`, экспорт из `core.schemas.api`. Проекций нет.

| Маршрут | Тело / query | Ответ `200` | Ошибки | Сервис-владелец и метод | Фабрика и её зависимости |
|---|---|---|---|---|---|
| `GET /calendar-workspaces` | — | `list[CalendarWorkspaceCard]` | — | `CalendarWorkspaceService.list_workspaces` | `get_calendar_workspace_service`: репозиторий воркспейсов |
| `POST /calendar-workspaces` | `CalendarWorkspaceWriteRequest` | `CalendarWorkspaceCard` | `400` | `.create_workspace` | `get_calendar_workspace_service` |
| `POST /calendar-workspaces/{workspace_id}` | `CalendarWorkspaceWriteRequest` | `CalendarWorkspaceCard` | `400` (основной, поле, дубликат), `404` | `.rename_workspace` | `get_calendar_workspace_service` |
| `DELETE /calendar-workspaces/{workspace_id}` | — | `CalendarWorkspaceDeleteResponse` | `400` (основной), `404` | `.delete_workspace` | `get_calendar_workspace_delete_service`: репозитории воркспейсов и занятий |
| `GET /calendar-workspaces/{workspace_id}/events?from=&to=` | query `from`, `to` (`datetime`, alias, обязательные) | `list[CalendarEventCard]` | `400`, `404` | `CalendarEventService.list_events` | `get_calendar_event_list_service`: репозитории занятий и воркспейсов |
| `POST /calendar-workspaces/{workspace_id}/events` | `CalendarEventCreateRequest` | `CalendarEventCard` | `400`, `404` | `.create_event` | `get_calendar_event_create_service`: репозитории занятий, воркспейсов, учеников, групп |
| `POST /calendar-events/{event_id}/time` | `CalendarEventTimeRequest` | `CalendarEventCard` | `400`, `404` | `.change_event_time` | `get_calendar_event_service`: репозиторий занятий |
| `DELETE /calendar-events/{event_id}` | — | `CalendarEventDeleteResponse` | `404` | `.delete_event` | `get_calendar_event_service` |

- Роутеры: `api/calendar_workspaces.py` (`prefix="/calendar-workspaces"`) и `api/calendar_events.py` (без `prefix`, полные пути, как `api/project_accesses.py`) — маршруты занятий принадлежат ресурсу занятий даже под путём воркспейса. Оба — с `require_teacher_access` и `UNAUTHORIZED_RESPONSE`. `api` вызывает сервис без ветвлений.
- `/{workspace_id}/events` — отдельный сегмент, конфликта с `POST /{workspace_id}` нет.
- Новые DTO и почему существующих недостаточно: `CalendarWorkspaceCard {id, name, is_main}` — `is_main` вычисляет сервис по UUID, чтобы frontend не дублировал константу; `CalendarWorkspaceWriteRequest {name}` — одно тело для создания и переименования: у операций одинаковые поля и правило наименования, а `id`/`is_main` карточки клиент не задаёт, поэтому карточка как тело не подходит (без скрытых дней отдельный DTO для второй настройки не нужен); `CalendarEventCard {id, workspace_id, student_id, group_id, starts_at, ends_at}` — без вложенных карточек ученика/группы (иначе смешение DTO разных ресурсов; имена frontend берёт из `GET /students` и `GET /student-groups`); `CalendarEventCreateRequest {student_id, group_id, starts_at, ends_at}`; `CalendarEventTimeRequest {starts_at, ends_at}` — только время, потому что DnD меняет лишь его, а повторная проверка участника сломала бы перенос занятий удалённых учеников; `CalendarWorkspaceDeleteResponse` / `CalendarEventDeleteResponse {status: "ok"}` — по ресурсу, как `StudentDeleteResponse` / `StudentGroupDeleteResponse`.
- Все классы — русский docstring и `Field(default=..., description=...)` (проверяет `tests/unit/test_model_descriptions.py`).
- Тексты `detail`: «Воркспейс не найден», «Занятие не найдено», «Основной воркспейс нельзя удалить», «Основной воркспейс нельзя переименовать», «Воркспейс с таким наименованием уже есть», «Укажите ученика или группу», «Указан несуществующий ученик», «Указана несуществующая группа», «Укажите время с часовым поясом», «Окончание занятия должно быть позже начала», «Занятие не может длиться больше 24 часов», «Конец интервала должен быть позже начала», «Интервал не должен превышать 42 суток», тексты длины наименования. Без UUID и ФИО.

### D7. Сервисы, протоколы, репозитории

- `CalendarWorkspaceService(workspace_repository, *, event_repository=None)` — владелец воркспейсов. Репозиторий занятий нужен только `delete_workspace` (каскадное мягкое удаление занятий), поэтому он необязательный, с `RuntimeError` при отсутствии и отдельной фабрикой, как у `FolderService`. Защита основного: `rename_workspace` и `delete_workspace` первым делом сравнивают `workspace_id` из пути с `MAIN_WORKSPACE_ID` и бросают `ClientError` — до чтения БД и независимо от тела.
- `CalendarEventService(event_repository, *, workspace_repository=None, student_repository=None, group_repository=None)` — владелец занятий. Список проверяет воркспейс; создание — воркспейс, ученика или группу; изменение времени и удаление работают только с занятием. Три фабрики (D6) собирают ровно нужное операции.
- Протоколы в `core/protocols/repositories/`: `calendar_workspace_repository_protocol.py` (`CalendarWorkspaceRepositoryProtocol`: `list_active`, `get_active`, `lock`) и `calendar_event_repository_protocol.py` (`CalendarEventRepositoryProtocol`: `list_active_in_range(workspace_id, from, to)`, `update_time_active(event_id, starts_at, ends_at) -> CalendarEvent | None`, `soft_delete_active(event_id) -> bool`, `soft_delete_for_workspace(workspace_id)`), оба наследуют `BaseRepositoryProtocol`, реэкспорт из `core.protocols.repositories`.
- Репозитории `repositories/calendar_workspace_repository.py` и `repositories/calendar_event_repository.py`, SQL только в них. Ученики и группы читаются существующими `StudentRepositoryProtocol.get_active_by_ids` / `StudentGroupRepositoryProtocol.get_active_by_ids` (новых методов не нужно) в той же сессии запроса — фасад не нужен.
- Фабрики репозиториев — в `depends/repositories.py` с `Depends(get_session, scope="function")`; фабрики сервисов — в `depends/services.py`. DI-фабрик утилит и `core/protocols/utils` задача не добавляет; `utils/seeding.py` — шаг старта приложения, через DI не отдаётся (D3).
- Порядок списка воркспейсов: основной, затем `fold_text(name)` и `id`. `fold_text` импортируется из `student_service` (как `StudentGroupService`), новый модуль функций не создаётся.

### D8. Конкурентные изменения

- `CalendarWorkspaceRepository.lock()` — `pg_advisory_xact_lock(7_310_014_216_513_020_013)` (ключ отличается от папок и учеников). Берут: создание, переименование, удаление воркспейса и создание занятия. Сидирование берёт собственную блокировку `…_014` (D3). Это исключает дубликат наименования, «воскрешение» воркспейса полной перезаписью `update()` во время удаления и занятие в удаляемом воркспейсе.
- Изменение времени и удаление занятия — одним условным `UPDATE … WHERE id = :id AND is_deleted = false RETURNING …` без блокировки: при параллельном каскадном удалении строка либо уже удалена (`404`), либо удаляется после. Базовый `update()` для занятий не используется — он перезаписал бы `is_deleted`.

### D9. Скрытие дней недели — вне задачи

Решение пользователя (проход 2): логику скрытия дней сейчас не реализуем, она войдёт в будущие глобальные настройки. Принятое толкование: скрытие исключено из задачи целиком — неделя всегда показывает 7 дней пн–вс; колонки, маршрута, DTO и UI скрытия нет. Для будущей задачи: FullCalendar 7 поддерживает опцию `hiddenDays: number[]` (0 = вс … 6 = сб; проверено в типах `@fullcalendar/react@7.2.0`), поэтому скрытие добавится опцией `WeekCalendar` без смены библиотеки, а функция границ оси (D10) сможет принимать только занятия видимых дней. Толкование подтверждено пользователем в проходе 3.

### D10. Границы оси времени

Решение пользователя (проход 3): ось всегда включает 09:00–18:00 и расширяется, если занятия показанной недели выходят за эти границы.

- Считает frontend чистой функцией `computeTimeAxisBounds(events, week)` в `features/schedule/services/scheduleWeek.ts`. `week` — интервал показанной недели `[понедельник 00:00, следующий понедельник 00:00)` в поясе браузера (тот же, что у запроса занятий, D4). Результат — `TimeAxisBounds { slotMinTime, slotMaxTime }` (строки `HH:mm:ss`) в `src/types/ui/schedule.ts`; `WeekCalendar` передаёт их в одноимённые опции FullCalendar. Новый тип нужен, потому что пара границ передаётся из хука в компонент и проверяется тестами как одно значение.
- Алгоритм. Каждое занятие обрезается интервалом недели и делится на отрезки по локальным полуночам. У отрезка берутся минуты суток начала `s` (0…1439) и окончания `e` (1…1440; окончание ровно в полночь — 1440); отрезки нулевой длины отбрасываются. `start = min(540, floor(min s / 60) · 60)`, `end = max(1080, ceil(max e / 60) · 60)`; без отрезков — 540…1080, то есть 09:00–18:00. Значение 1440 выдаётся как `24:00:00` — FullCalendar принимает такой `slotMaxTime`.
- Округление — до целого часа: подписи оси идут по часам, а шаг перетаскивания (`snapDuration` 5 минут) остаётся мелким. Округление до слота (30 минут) отвергнуто: граница оказалась бы посреди часа без подписи.
- Через полночь: занятие ср 23:00 – чт 01:00 даёт отрезки 23:00–24:00 и 00:00–01:00, ось 00:00–24:00. Занятие, начавшееся в воскресенье предыдущей недели, учитывается только частью внутри показанной недели. Время суток — по настенным часам браузера, в том числе в день перехода на летнее время.
- Примеры (они же тесты, tasks 4.3): нет занятий → 09–18; 10:00–11:00 → 09–18; 07:30–08:30 → 07–18; 17:00–20:15 → 09–21; 17:00–20:00 → 09–20; вт 08:30–09:15 и чт 19:00–20:10 → 08–21; ср 23:00 – чт 01:00 → 00–24; вс предыдущей недели 23:00 – пн 01:00 → 00–18; 22:00–00:00 → 09–24.
- Почему frontend: границы зависят от пояса браузера, а занятия недели уже загружены; backend без пояса посчитать их не может. Почему неделя, а не весь воркспейс: не нужен отдельный агрегирующий запрос с поясом; цена — ось может расширяться на одних неделях и не расширяться на других.
- Следствие: ось не уже рабочего дня 09:00–18:00, поэтому перенос и изменение границ в рабочем дне доступны всегда. Ось пересчитывается после каждого перезапроса недели; во время перетаскивания она не меняется, вывести занятие за ось перетаскиванием нельзя.

### D11. Библиотека календаря: FullCalendar 7

Проверено `npm view` 2026-12-22 (сеть доступна) и чтением типов из `npm pack` во временном каталоге:

| Библиотека | Версия, лицензия | React 19 / Next 16 | Неделя + DnD + resize | День / месяц | Множественный выбор | Вывод |
|---|---|---|---|---|---|---|
| **FullCalendar** `@fullcalendar/react` | 7.2.0 (17.12.2026), MIT; плагины — подпути пакета | peer `react ^17‖^18‖^19`, клиентский компонент | `timeGridWeek`, `@fullcalendar/react/interaction`: `editable`, `eventResizableFromStart`, `eventDrop`, `eventResize`, `eventAllow`, `snapDuration`; также `hiddenDays`, `firstDay`, `slotMinTime`/`slotMaxTime`, `allDaySlot`, `expandRows`, `dayHeaderContent`, `eventDidMount`, локаль `ru` | `timeGridDay`, `dayGridMonth` в том же пакете | Нет встроенного (внутренний выбор — одно событие); строится на `eventClick` с модификаторами и классах событий | **Выбран** |
| react-big-calendar | 1.20.0 (06.2026), MIT | peer до `^19` | Аддон DnD с resize | Да (`day`, `month`, `agenda`) | Только одиночный `selected` | Тянет в `dependencies` сразу `moment`, `moment-timezone`, `luxon`, `globalize`, `lodash`; стили SCSS, слабее кастомизация заголовков |
| Schedule-X `@schedule-x/react` | адаптер 4.1.0, ядро 4.9.2, MIT | Внутри — Preact + `@preact/signals` | Плагины `drag-and-drop`/`resize` отстают (3.7.3), у `resize` нет поля `license` в npm | Да | Нет | Два рантайма UI, несогласованные мажоры плагинов, юридический риск |
| TOAST UI `@toast-ui/react-calendar` | 2.1.3, обновлён 08.2022, MIT | peer `>=16.8` | Да | Да | Нет | Не поддерживается 4 года |
| EventCalendar `@event-calendar/core` | 5.24.2, MIT | Svelte 5, официальной обёртки React нет | Да | Да | Нет | Нужна своя обёртка над Svelte |
| Своя сетка на antd | — | — | Всё вручную | Вручную | Вручную | Неоправданный объём |

- Подключение: `@fullcalendar/react@7.2.0` (точная версия — молодой мажор, 7.0.0 вышел 19.06.2026) и обязательный peer `temporal-polyfill@^1.0.9`; плагины `@fullcalendar/react/timegrid` и `@fullcalendar/react/interaction`, тема `@fullcalendar/react/themes/classic` со стилями `skeleton.css` + `theme.css` + `palette.css` (цвета подгоняются под токены antd через CSS-переменные в `schedule.css`). Пакеты v6 (`@fullcalendar/core@6`, `@fullcalendar/timegrid`, `@fullcalendar/interaction`, `@fullcalendar/daygrid` — их `latest` всё ещё 6.1.22) **не ставить**: README v7 прямо запрещает смешивать.
- Цвета занятий (вне задачи, возможность на будущее; проверено по `.d.ts` `@fullcalendar/react@7.2.0`): у события (`EventInput`, `EVENT_UI_REFINERS`) — `color` (цвет занятия) и `contrastColor` (текст поверх цвета), `className`/`class` (строка классов); у календаря — `eventColor`, `eventContrastColor`, `eventClass` (строка или функция от `EventDisplayInfo`), `backgroundEventColor` для фоновых; своя разметка — `eventContent`, доступ к DOM — `eventDidMount`; изменение у готового события — `event.setProp('color', …)`. Свойств v6 `backgroundColor`/`borderColor`/`textColor`/`classNames` и опций `eventBackgroundColor`/`eventBorderColor`/`eventTextColor`/`eventClassNames` в v7 нет (переименованы, см. `skills/fullcalendar-react-upgrade-to-v7` в пакете); отдельный цвет рамки — через CSS-класс.
- Премиум FullCalendar (resource/timeline) не нужен: неделя, день, месяц, DnD и resize — MIT.
- Множественный выбор (будущая задача): состояние выбранных `id` в хуке, `eventClick` с `ctrlKey`/`metaKey`/`shiftKey`, подсветка классом события; групповой перенос — применение дельты `eventDrop` ко всем выбранным и пакетный маршрут backend. Ни одна бесплатная библиотека из таблицы не даёт группового DnD «из коробки».
- `dayjs` объявляется явной зависимостью `^1.11.23` (та же версия, что уже стоит через antd): `DatePicker picker="week"` возвращает `Dayjs`, а импорт транзитивного пакета без объявления хрупок. Неделя с понедельника считается собственной функцией (ISO), не через глобальную локаль dayjs.

### D12. Frontend: структура

- Маршрут `src/app/schedule/page.tsx` монтирует `@/features/schedule/app/page` (`ScheduleScreen`). Меню: пункт `schedule` (`CalendarOutlined`, `/schedule`) между `projects` и `students`; `resolveSelectedKeys` учитывает `/schedule` и вложенные пути.
- `features/schedule/services`: `calendarWorkspaces.ts` (Zod-схемы `satisfies z.ZodType<Dto>`, `fetchCalendarWorkspaces`, `createCalendarWorkspace`, `renameCalendarWorkspace`, `deleteCalendarWorkspace`, форма наименования), `calendarEvents.ts` (`fetchWeekEvents`, `createCalendarEvent`, `changeCalendarEventTime`, `deleteCalendarEvent`, форма занятия), `scheduleWeek.ts` (понедельник недели, разбор/формат `?week=`, интервал недели с поясом браузера, `computeTimeAxisBounds`), `participants.ts` (загрузка `GET /students` и `GET /student-groups` со своими Zod-схемами по общим типам `src/types/api/*`, подпись занятия).
- `formatStudentName` переносится из `features/students/services/students.ts` в `src/lib/studentName.ts` (общая чистая функция без React/API); фича «Ученики» импортирует её оттуда, тесты переносятся. Так фичи по-прежнему не импортируют друг друга.
- `features/schedule/hooks`: `useScheduleUrlState` (`workspace`, `week` в адресе), `useCalendarWorkspaces`, `useWorkspaceEditor`, `useWeekEvents`, `useScheduleParticipants`, `useEventEditor`, `useEventInteractions` (drop/resize/контекстное удаление с откатом `revert()` при ошибке).
- `features/schedule/ui`: `ScheduleScreen`, `WorkspaceSelect`, `WorkspaceFormModal`, `WeekSwitcher`, `WeekCalendar` (единственный модуль, импортирующий FullCalendar), `CalendarEventFormModal`, `schedule.css`.
- Типы: `src/types/api/calendarWorkspaces.ts`, `src/types/api/calendarEvents.ts`, `src/types/ui/schedule.ts` (значения форм, ошибки форм, границы оси, состояние адреса).

### D13. Frontend: экран

- `TableViewLayout`: слева — `WorkspaceSelect`, справа — `WeekSwitcher` (`LeftOutlined` «Предыдущая неделя», `DatePicker picker="week"` с форматом «21.12–27.12.2026», `RightOutlined` «Следующая неделя»).
- `WorkspaceSelect`: после списка из API — вариант «Добавить воркспейс» вместо внешней кнопки. Его служебное значение не UUID: открывает `WorkspaceFormModal`, не попадает в URL или запросы. Выбор меняется только при успехе создания. `optionRender` добавляет `IconButton` «Изменить»/«Удалить» с `stopPropagation` на `mousedown`/`click` только реальным неосновным воркспейсам.
- `WeekCalendar`: `initialView="timeGridWeek"`, `headerToolbar={false}`, `firstDay={1}` (все 7 дней пн–вс, опция скрытия дней не передаётся), `allDaySlot={false}`, `slotMinTime`/`slotMaxTime` из D10, `slotDuration="00:30:00"`, `snapDuration="00:05:00"`, `height="100%"`, `expandRows`, `locale` `ru`, 24-часовые подписи, `editable`, `eventResizableFromStart`, `eventAllow` — начало и конец в одном локальном дне; смена недели — `getApi().gotoDate(monday)`.
- Заголовок дня (`dayHeaderContent`): одна компактная строка без переноса, «Пн 21.12» и у правого края ячейки доступный `IconButton` «+» с подсказкой «Добавить занятие» → `CalendarEventFormModal` с датой колонки.
- ПКМ: `eventDidMount` обрабатывает `contextmenu` (`preventDefault`), меню у указателя привязано к ID занятия. Только выбор единственного пункта «Удалить занятие» закрывает меню и вызывает прежний `modal.confirm` («Удалить занятие?», красная кнопка «Удалить»). Закрытие без выбора и отмена ничего не удаляют. После подтверждения — `DELETE` по этому ID; `404` — предупреждение и перезапрос недели.
- `CalendarEventFormModal`: один обязательный `Select showSearch` без `Segmented`, активные группы «Г: Наименование группы» и ученики «У: Фамилия Имя О» (инициал без точки, пустые части пропускать). Формат только для селекта. Ключ варианта включает вид и UUID, чтобы совпавшие UUID разных ресурсов не смешивались. Выбор задаёт `kind` и `participantId` вместе; в прежнем DTO заполнен только соответствующий ID, другой — `null`.
- `TimePicker` «Начало»/«Окончание» (`HH:mm`, `minuteStep=5`), дата колонки только для чтения. При каждом выборе начала сразу записать в поле окончания время на час позже. Ручную правку сохранять до нового выбора начала. При отправке `validateCalendarEventForm` берёт оба поля как есть, без подстановки часа. Прежняя проверка `end > start` на одной дате блокирует и 23:30 → 00:30; можно исправить на 23:55. `400` — текст `detail` в окне.
- Подпись занятия: «10:00–11:00» и «Фамилия Имя О.» / наименование группы; отсутствующий в активных списках — «Ученик удалён» / «Группа удалена».
- Высота: корень экрана и тело `TableViewLayout` — `flex: 1; min-height: 0`; FullCalendar с `height="100%"` прокручивает сетку времени внутри себя; минимальная ширина колонки дня задаётся в `schedule.css`, при нехватке ширины прокручивается тело календаря. Документ не прокручивается.

### D14. Тестирование

- Backend: фейки `tests/calendar_fakes.py` (частичный уникальный индекс, FK, мягкое удаление, условные обновления); unit-тесты Entity, сервисов, репозиториев (компиляция SQL под `postgresql.dialect()`), метаданных и ревизии (родитель, единственная голова, ревизия не вставляет данных); сидирования (явный UUID и совпадение с Entity, соответствие JSON константам сервиса, транзакция и блокировка до записи, откат, настройка и `lifespan`), общего `upsert_many` и SQL блокировки на подменённой сессии; API-тесты всех маршрутов, включая `400` без `422`, `401`, OpenAPI без `422`, только `POST`/`DELETE`.
- Frontend (Vitest + MSW): чистые функции `scheduleWeek.ts` (понедельник, `week`-параметр, границы оси с округлением и переходом через полночь, интервал недели при переходе на летнее время в поясе с DST через `TZ`), Zod-отказы, хуки. `ScheduleScreen` тестируется с подменой `WeekCalendar` (`vi.mock`) на заглушку, вызывающую переданные колбэки: jsdom не даёт раскладки, нужной FullCalendar для DnD. Настоящие перетаскивание, resize и ПКМ — в Playwright `e2e/schedule.spec.ts` против живых контейнеров (тестовый воркспейс создаётся и удаляется через API в самом сценарии).

## Risks / Trade-offs

- [FullCalendar 7 молод (7.0.0 — 06.2026), API v7 отличается от массы примеров v6] → точная версия `7.2.0`, только подпути `@fullcalendar/react/*`, вся интеграция в одном `WeekCalendar`; в README v7 есть руководство миграции.
- [Новый peer `temporal-polyfill` и CSS темы в App Router] → глобальные стили импортируются в клиентском модуле `WeekCalendar`; проверка `npm run build` и пересборка контейнера.
- [В v7 значения `event.start`/`end` могут иметь иное представление, чем `Date` v6] → преобразование к ISO в одной функции сервиса с тестом; реальный DnD — в Playwright.
- [jsdom не умеет раскладку FullCalendar] → логика вынесена в хуки и чистые функции; DnD, resize, ПКМ проверяются E2E.
- [Перетаскиванием нельзя вывести занятие за ось (раньше её начала или позже окончания)] → ось не уже 09:00–18:00 (D10); занятие вне оси создаётся через окно с нужным временем, после перезапроса недели ось расширяется.
- [Ученик или группа удалены — занятие остаётся с подписью «Ученик удалён»] → осознанно: история не теряется, удаление занятия — ПКМ.
- [Основной воркспейс удалён вручную в БД] → API удаление запрещает; мягкое удаление сидирование отменяет при следующем старте; физическое удаление при занятиях запрещает `RESTRICT`, без занятий сидирование вставит строку заново.
- [Backend стартует раньше миграции или на инстансе с `SKIP_MIGRATIONS=true` без таблиц] → `lifespan` падает на отсутствующей таблице, приложение не принимает запросы; порядок обеспечивают `make be-migrate` и `deploy.sh` (с проверкой `/health` и откатом образа), `restart: always` перезапускает контейнер после миграции; аварийно — `SEEDING_ENABLED=false`.
- [Пока основной был удалён вручную, создан воркспейс «Основной»] → восстановление нарушит частичный уникальный индекс, старт упадёт; возможно только после ручной правки БД, лечится переименованием в БД; описать в инструкции.
- [Ошибка в JSON сида] → старт падает до приёма запросов, транзакция сидирования откатывается; защищает unit-тест JSON и проверка `/health` в `deploy.sh`.
- [Пояс: преподаватель в другом поясе видит занятия в своём локальном времени] → ожидаемое поведение для UTC-хранения; явная настройка пояса — вне задачи.
- [Каскадное мягкое удаление занятий воркспейса массовое] → одна транзакция и блокировка; объёмы — сотни строк.

## Migration Plan

1. `alembic upgrade head` (`make be-migrate`): ревизия `20261222_0006` создаёт пустые таблицы.
2. Пересборка и старт backend (`make be-build && make be`): `lifespan` сидирует основной воркспейс; повторные старты дублей не создают. На сервере порядок «миграция → старт» обеспечивает `deploy.sh`.
3. Пересборка frontend-контейнера (`npm install` добавит `@fullcalendar/react`, `temporal-polyfill`, `dayjs` в `package-lock.json`).
4. Откат: `alembic downgrade 20261221_0005` удаляет обе таблицы вместе с занятиями — только вместе с откатом образа backend, иначе новый backend не стартует (сидирование не найдёт таблицу); frontend откатывается предыдущим образом.

## Open Questions

Открытых вопросов нет. Учтены ответы пользователя. Проход 2: штатное сидирование по образцу MoneyHelper (D3); только разовые занятия, повторы и шаблоны — другие задачи (D2). Проход 3: ось 09:00–18:00 с расширением по занятиям показанной недели (D10); скрытие дней и глобальные настройки исключены целиком (D9); реализация разрешена.
