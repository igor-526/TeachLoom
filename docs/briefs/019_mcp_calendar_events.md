# Бриф задачи 019

## Router
### Проход 1 — 2026-12-28
**Итог**

- Задача `docs/tasks/019_mcp_calendar_events.md`. Маршрут planner → backend → MCP → quality_gate.
- Задача 018 принята и архивирована. HEAD `3d870a0351b4863297a85d3c3018c5a42d3a080b`, рабочее дерево чистое.
- SHA256 `Makefile`: `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`.
- SHA256 `services/backend/Makefile`: `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`.
- SHA256 `services/backend/.env`: `ef7736c0449a3ec599f0a268578d48917349816f484d96fec8ef7d8e7bd72519`.

**Журнал**

- Получены HEAD, git status и SHA256 защищённых файлов. Сверен итог приёмки в брифе 018.

- Router повторно подтвердил четыре артефакта done и strict validate (exit 0). Backend передан scope из handoff.

## Handoff

- role: backend (`agents/backend.md`) → mcp (`agents/mcp.md`) → quality_gate (`agents/quality_gate.md`).
- task: `docs/tasks/019_mcp_calendar_events.md`, чтение и полное управление отдельным занятием.
- profile: QG-FULL.
- openspec: `add-mcp-calendar-events`, `openspec/changes/add-mcp-calendar-events/`, proposal.md, specs/{calendar-backend,mcp-service}/spec.md, design.md, tasks.md. Status done 4/4, validate strict exit 0.
- write_scope backend: `services/backend/src/**` и `services/backend/tests/**` в части календаря, интеграции, DI и OpenAPI, `docs/CHANGELOG.md` («Не выпущено»), отметки 1.1–1.3 tasks.md, раздел Backend.
- write_scope mcp: `services/mcp-service/**`, `docs/instructions/mcp.md`, `.agents/skills/mcp-smoke/**`, `.claude/skills/mcp-smoke/SKILL.md`, отметки 2.1–2.3 и 3.1 tasks.md, раздел MCP.
- write_scope gate: раздел Quality_gate.
- read_scope общий: задача 019 целиком, все указанные артефакты, текущие specs календаря, статусов, токена и MCP, правила ролей, checks и smoke, разделы «Итог» предыдущих ролей, свой scope.
- read_scope backend: api/{integrations,calendar_events,calendar_workspaces,user_settings}.py, depends, core/{services,schemas,entities,protocols}, repositories, models, тесты календаря, интеграций, OpenAPI, контракты студентов и групп, Compose и настройки запуска.
- read_scope MCP: итог Backend, опубликованные схемы, API и DTO интеграции, Compose обоих сервисов, конфигурация клиента и smoke. Gate читает оба scope, diff и базовые версии.
- skip: frontend, архив, шаблоны недель за пределами совместимости блокировок, содержимое .env. Оба Makefile только для чтения.
- acceptance: пункты 1–4 задачи 019, семь операций и инструментов, токен и аннотации, границы 42 суток и 24 часа, UTC и пересечение полуинтервала, исторические участники, обе смены участника, сохранение UUID и пропусков, независимая очистка, атомарность отказов, 404 после удаления.
- verify backend: make format, make lint, make test, uv run basedpyright, make be-build, make be, health, статус Alembic, OpenAPI и полный HTTP smoke с проверкой операций UI. Передать HTTP-контракт, Docker-адрес и статус миграций.
- verify mcp: uv run ruff format --check ., uv run ruff check ., uv run basedpyright, uv run pytest, пересборка обоих сервисов, оба health, полный mcp-smoke реальным клиентом, сверка обычным API, ошибки, логи, Sentry и очистка данных.
- verify gate: повторить QG-FULL независимо, проверить готовность OpenSpec, сохранность основных спецификаций, diff и SHA256.
- baseline: HEAD `3d870a0351b4863297a85d3c3018c5a42d3a080b`, исходно чисто, пути и SHA256 в «Итоге» Router выше.

## Planner

### Проход 1 — 2026-12-28
**Итог**

- Подготовлено изменение `add-mcp-calendar-events`. Готовность 4/4 и строгая проверка подтверждены. Передача backend, затем MCP и QG-FULL.
- Дельта создания учитывает существующие статус и комментарий из 016. Длительность задаётся границами интервала, новый UUID участника заменяет прежний выбор. Для пропущенного участника сохраняется историческая ссылка.

**Журнал**

- Сверены calendar-backend, calendar-status-settings, mcp-service, teacher-integration-token, роутеры, CalendarEventService, CalendarEvent, репозиторий, настройки и инструменты 018.
- `openspec new change add-mcp-calendar-events` → 0 → создано изменение spec-driven.
- `openspec status --change add-mcp-calendar-events --json` → 0 → все четыре артефакта done.
- `openspec validate add-mcp-calendar-events --type change --strict --no-interactive` → 0 → изменение валидно.

## Backend

### Проход 1 — 2026-12-28
**Итог**

- Backend реализован, OpenSpec 1.1–1.3 выполнены. Docker `http://backend-service:8000` в `teachloom_network`, с хоста `http://127.0.0.1:8400`. Alembic `20261225_0010 (head)`, новых миграций нет.
- Префикс `/api/integrations`, заголовок `X-Integration-Token` на всех семи операциях. Успех 200. Ошибки 400/401/404 содержат строковый `detail`. OpenAPI публикует 401 для каждой операции без 422.
- `GET /calendar-workspaces` возвращает массив `{id,name,is_main}` с основным первым. `GET /calendar-statuses` возвращает массив `{id,name,color}` в порядке настройки.
- `GET /calendar-workspaces/{workspace_id}/events` требует ISO 8601 `from` и `to` с поясом, возвращает массив карточек со строгим пересечением полуинтервала длиной до 42 суток. `POST` по этому пути создаёт занятие и возвращает карточку.
- `GET /calendar-events/{event_id}` возвращает карточку, `POST` частично редактирует и возвращает карточку, `DELETE` мягко удаляет и возвращает `{"status":"ok"}`. Карточка содержит `id`, `workspace_id`, `student_id`, `group_id`, `starts_at`, `ends_at`, `status_id`, `comment`. Даты в UTC с `Z`.
- При создании требуются границы и один активный участник. При правке пропуск участника сохраняет исторический UUID, новый участник заменяет обе ссылки. Пропуск поля сохраняет значение, `status_id: null` снимает статус, `comment: null` или `""` очищает комментарий. Интервал занятия положительный, до 24 часов. Правка объединённого состояния атомарна.

**Журнал**

- `make format`, `make lint`, `make test`, `uv run basedpyright` → 0 → 741 тест, покрытие 99,00%, типизация без замечаний. Точечный прогон дал 55 зелёных тестов, общепроектный порог покрытия подтвердил полный прогон.
- `make be-build`, `make be` → 0 → сервис доступен, GET /health → 200, неизвестный путь → 404, PUT /health → 400.
- `alembic current --check-heads` в контейнере → 0 → `20261225_0010 (head)`.
- Живой HTTP smoke → 0 → проверены OpenAPI, 401 с валидной cookie, справочники, поиск участника, полночь, UTC, границы, перенос, обе смены участника, атомарные отказы, очистка полей, историческая ссылка через UI, параллельное снятие статуса и мягкое удаление. Временные записи очищены, токен отозван.
- При первом HTTP-прогоне исправлены ожидание `Cache-Control: no-store` для 400/404 и извлечение статуса при проверке очистки. Повторный прогон подтвердил `no-store` для 200/401, данные обоих прогонов очищены.
- `git diff --check` и строгая валидация OpenSpec → 0. SHA256 обоих Makefile и backend .env совпадают с baseline.

### Проход 2 — 2026-12-28
**Итог**

- После замечания gate общий тип `CalendarDateTime` снова передаёт разбор формата Pydantic. Проверка начала строки и типа значения исключает Unix timestamp. Произвольный разделитель `X` отклоняется на чтении и записи, допустимые форматы прежнего парсера сохранены.
- Регрессионный тест проверяет 400 при чтении и правке через обычный и интеграционный API, создание через обычный API с допустимыми форматами и сохранение карточки после отклонённой правки.

**Журнал**

- `make format`, `make lint`, `make test`, `uv run basedpyright` → 0 → 742 теста, покрытие 99,00%, типизация без замечаний.
- `make be-build`, `make be` → 0. Первый запрос health пришёл до готовности приложения, повторный `GET /health` → 200.
- Живой HTTP smoke → 0 → оба маршрута чтения возвращают 400 со строковым `detail` для `X` и Unix timestamp, 200 для прежних форматов, включая строчные `t` и `z`, дробную секунду и смещение `+0300`. OpenAPI сохраняет `date-time` и ответы без 422. Временный токен отозван.
- `alembic -c alembic.ini current --check-heads` → 0 → `20261225_0010 (head)`. Строгая валидация OpenSpec и `git diff --check` → 0.

## MCP

### Проход 1 — 2026-12-28
**Итог**

- Семь инструментов календаря подключены к интеграционному API. Четыре чтения помечены `readOnlyHint`, мягкое удаление — `destructiveHint` и требованием явной просьбы.
- `list_calendar_events` принимает `workspace_id`, `range_start`, `range_end`. Транспорт передаёт границы как `from` и `to`, включая смещение. Правка сериализует фактически переданные поля, включая явные `null` и пустой комментарий.
- Обновлены инструкция MCP, основной skill mcp-smoke, его адаптер и протокольный сценарий. Отмечены пункты OpenSpec 2.1–2.3 и 3.1.
- Пройдены 57 тестов MCP, покрытие 99,81%. Полный smoke подтвердил приёмку 019, совместимость 018, ротацию, отзыв и маскирование. Временные данные убраны, токен отозван.

**Журнал**

- `uv run ruff format --check .`, `uv run ruff check .`, `uv run basedpyright`, `uv run pytest` из `services/mcp-service` → 0. Проверены точные HTTP-запросы, сохранение пропусков и явных очисток, отсутствие повтора POST при таймауте, аннотации и маскирование ошибок, событий и span Sentry.
- `make be-build`, `make be`, `docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build --wait` → 0. Порты определены через Compose, backend 8400 и MCP 8411. Оба `GET /health` → 200.
- `mcp_call.py`, сценарий `lifecycle` официальным клиентом → 0. Проверены выбранные ученик и группа, порядок статусов, переход через полночь, UTC, обе границы пересечения, атомарный перенос, смена участника в обе стороны, сохранение UUID и деталей, очистка, 2047 символов и отказы без записи. Мягкое удаление сверено с обычным API. Временные воркспейсы, статус, ученики и группы очищены.
- Для запуска без пароля использована краткоживущая тестовая сессия из штатной фабрики backend в контейнере. Cookie и токены оставались в памяти. Bearer и URL, ротация и отзыв подтверждены. Журналы обоих контейнеров не содержат тестовых секретов, путь MCP отображён как `/t/***/mcp`.
- `git diff --check` и строгая валидация OpenSpec → 0. SHA256 обоих Makefile и backend .env совпадают с baseline.


## Quality_gate

### Проход 1 — 2026-12-28
**Итог**

FAIL по QG-FULL. Синтаксическая проверка времени допускает значения за пределами ISO 8601.

**Замечания**

- `services/backend/src/core/schemas/api/calendar_events.py`, `_parse_calendar_datetime` / ожидалось отклонение границы с разделителем X как времени вне ISO 8601 / живой `GET /calendar-workspaces/{workspace_id}/events` с `from=2026-12-28X10:00:00Z` и корректным `to` вернул HTTP 200. Тот же парсер применяется в интеграционном API и при записи / backend.

**Журнал независимых проверок**

- `openspec status --change add-mcp-calendar-events --json` → 0 → 4 артефакта done. `openspec validate add-mcp-calendar-events --type change --strict --no-interactive` → 0. Сверены задачи, дельты и diff.
- `git diff --check` → 0. Основные specs и архив без изменений. SHA256 защищённых файлов совпали с baseline.
- Backend `make format`, `make lint`, `make test`, `uv run basedpyright` → 0 → 741 тест, покрытие 99,00%, типизация без замечаний. Тесты существующих операций UI прошли.
- MCP `uv run ruff format --check .`, `uv run ruff check .`, `uv run basedpyright`, `uv run pytest` → 0 → 57 тестов, покрытие 99,81%, типизация без замечаний. Набор включает Sentry.
- `make be-build`, `make be`, `docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build --wait` → 0. Alembic `current --check-heads` → 0 → `20261225_0010 (head)`.
- Живой OpenAPI → 7 операций с 401 без 422. 14 запросов с cookie и отсутствующим либо неверным integration token → 401 со строковым detail. Оба health → 200, backend PUT /health → 400, неизвестный путь → 404.
- Официальный MCP-клиент, сценарий `lifecycle` → 0. Пройдены пункты 1–4 с повторным чтением обычным API, сценарии 018, Bearer/URL, ротация, отзыв, очистка, маскирование журналов. Тестовая сессия выпущена штатной фабрикой backend, секреты оставались в памяти.

### Проход 2 — 2026-12-28
**Итог**

PASS по QG-FULL. Независимый живой прогон подтвердил устранение замечания и выполнение пунктов приёмки 1–4. Обычный API и интеграция вернули 400 для разделителя X, Unix timestamp и времени без пояса, сохранив 200 для UTC, строчных t/z, дробных секунд и смещения +0300.

**Журнал независимых проверок**

- `openspec status --change add-mcp-calendar-events --json` → 0 → четыре артефакта done. `openspec validate add-mcp-calendar-events --type change --strict --no-interactive` и `git diff --check` → 0. Основные specs и архив сохранены. Контрольные суммы защищённых файлов совпали с baseline.
- Backend `make format`, `make lint`, `make test`, `uv run basedpyright` → 0 → 742 теста, покрытие 99,00%, типизация без замечаний. Регрессия чтения, создания, правки и существующих операций UI пройдена.
- MCP `uv run ruff format --check .`, `uv run ruff check .`, `uv run basedpyright`, `uv run pytest` → 0 → 57 тестов, покрытие 99,81%, типизация без замечаний. Набор включает Sentry.
- `make be-build`, `make be`, `docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build --wait` → 0. Оба health → 200. Alembic `current --check-heads` → 0 → `20261225_0010 (head)`.
- Живой OpenAPI → 7 операций с 401 без 422. 14 запросов с cookie и отсутствующим либо неверным integration token → 401 со строковым detail. Неверные границы по обычному и интеграционному API → 400 со строковым detail. Backend PUT /health → 400, неизвестный путь → 404.
- Официальный MCP-клиент, сценарий `lifecycle` → 0 → приёмка 019 и регрессия 018, сверка с обычным API, Bearer/URL, ротация, отзыв, очистка и маскирование. Сессия выпущена штатной фабрикой backend, секреты оставались в памяти.

## Router
### Приёмка — 2026-12-28

- Backend и MCP переданы последовательно. Замечание QG-FULL о произвольном разделителе времени возвращено backend. После исправления повторный независимый QG-FULL завершился PASS. OpenSpec 7/7.

### Завершение — 2026-12-28

- По поручению пользователя синхронизированы `calendar-backend` и `mcp-service`: обновлено одно требование, добавлено шесть.
- `openspec validate --specs --strict` → 0 до и после архивирования, 32 спецификации прошли. Архив `2026-12-28-add-mcp-calendar-events`.
- Изменения остаются в «Не выпущено». Реализация, спецификации и этот бриф входят в коммит задачи 019.
