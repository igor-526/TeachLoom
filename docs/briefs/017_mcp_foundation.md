# 017. Фундамент MCP и токен преподавателя

## Router

### Итог

2026-12-25, проход 1. HEAD `0e0039604cfb53ddafeb40596f83c6521b96d788`. Рабочее дерево содержит исходные изменения проектных инструкций и постановки 017–020. Makefile: `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`. Backend Makefile: `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`.


### Завершение

2026-12-25. По отдельной команде пользователя после PASS созданы артефакты OpenSpec задачи 017. Спецификации `mcp-service` и `teacher-integration-token` синхронизированы, изменение перенесено в `openspec/changes/archive/2026-12-25-mcp-foundation`.

- `openspec validate mcp-foundation --strict` → 0 → изменение валидно.
- `openspec validate --specs --strict` → 0 → 32 спецификации прошли.
- `openspec archive mcp-foundation --skip-specs --yes` → 0 → 7 из 7 задач, архив после отдельной синхронизации.
- В коммит входят код, проверочные сценарии, инструкции сервисов и артефакты 017. Правки общих правил, пересекающиеся с исходной рабочей копией, оставлены в рабочем дереве.

## Handoff

- role: backend → mcp → независимый quality_gate, последовательно через router.
- task: [017](../tasks/017_mcp_foundation.md), только фундамент и whoami. Профиль (profile) QG-FULL.
- baseline: HEAD и SHA256 в итоге Router, /tmp/teachloom-017-baseline-{status,diff}. Сохранить dirty и untracked, оба Makefile только читать.
- read_scope: задача 017, Handoff и итоги brief, AGENTS.md, проектный пайплайн, назначенная роль, соответствующие skills, проверки, инструкции агента и smoke, файлы в scope ниже. PanLab через wsl.exe -d PanLab, задача и brief 011_1, инструкция mcp и services/mcp-service как пример.
- backend читает services/backend/src/{main,api/auth,depends/auth,core/services/auth_service,utils/configure_sentry}.py, DI, модели, миграцию 0009, tests/api/test_auth.py, backend Compose и checklist-backend.
- mcp читает также итог Backend, API-схемы и тесты интеграции, настройки сети backend Compose. Gate читает оба scope и diff относительно baseline.
- write_scope backend: services/backend/** кроме Makefile и секретов, docs/instructions/{backend,agents,smoke}.md, README.md, docs/CHANGELOG.md («Не выпущено»), ## Backend.
- Backend до передачи создаёт agents/mcp.md и обновляет маршрутизацию и проверки в AGENTS.md, agents/{router,planner,backend,quality_gate}.md, .agents/skills/{project-pipeline,backend,quality-gate,smoke}/ и docs/briefs/EXAMPLE.md по необходимости.
- write_scope mcp: services/mcp-service/**, .docker-compose/docker-compose.mcp.yml, docs/instructions/mcp.md, .agents/skills/mcp-smoke/** и тонкий адаптер .claude/skills/mcp-smoke/SKILL.md, ## MCP.
- write_scope quality_gate: только ## Quality_gate. Router заранее создаёт секции.
- skip: OpenSpec, UI, задачи 018–020, релиз, деплой. Не переносить пользователей, workspace и Makefile PanLab.
- acceptance: все пункты «Решения» и «Приёмка» 017. GET/POST/DELETE /auth/integration-token через require_teacher_access, no-store, только POST выдаёт секрет. Единственный бессрочный токен, атомарная замена даже при конкуренции, хранить только хеш и время выпуска без сидирования.
- IntegrationTokenService отвечает за жизненный цикл и проверку, SQL в профильном репозитории через Protocol и общий DI сессии, схемы API отдельно для статуса, выпуска и me, переиспользовать подходящие ответы.
- GET /api/integrations/me через отдельную зависимость X-Integration-Token. В обоих режимах без него, только с cookie и с неверным значением 401. Успех подтверждает роль преподавателя без вымышленных данных профиля.
- MCP SDK, stateless Streamable HTTP JSON, HTTP только из репозитория к /api/integrations. Проверить изоляцию параллельных вызовов, строковый detail, отсутствие повтора записи при таймауте и секретов в путях, заголовках, ошибках, логах и Sentry обоих сервисов.
- verify backend: из services/backend make format, make lint, make test (≥90%), uv run basedpyright. Проверить diff, OpenAPI без 422, Alembic upgrade/current=head, из корня make be, /health и полный docs/instructions/smoke.md в тестовой среде.
- verify mcp: из services/mcp-service uv run ruff format --check ., uv run ruff check ., uv run basedpyright, uv run pytest. Из корня docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build, оба /health 200.
- mcp-smoke реальным клиентом initialize → tools/list → tools/call whoami (английское описание, readOnlyHint) через Bearer и /t/<token>/mcp, затем ротация и отзыв без рестарта, проверить недействительные токены и логи без вывода секретов.
- Gate независимо повторяет QG-FULL обоих scope с полной матрицей smoke и пересборкой после последних правок, сверяет инструкции, ссылки, роли, baseline и отсутствие утечек.

## Planner

### Итог

2026-12-25, проход 1. Сейчас /auth обслуживает вход преподавателя через cookie, последняя миграция 0009. Интеграционную авторизацию и MCP предстоит добавить. Постановка 017 достаточна, вопросов нет. Передать backend, затем MCP и gate.

### Журнал

2026-12-25, проход 1. `git rev-parse HEAD`, `sha256sum Makefile services/backend/Makefile` → 0 → совпали с Router. `wsl.exe -d PanLab -- head` → 0 → сверены постановка 011_1, brief и инструкция MCP. Проверки реализации остаются исполнителям и gate.

## Backend

### Итог

2026-12-25, проход 1. Backend готов к передаче MCP.

- `GET /auth/integration-token` возвращает `configured` и `issued_at` (UTC или `null`). `POST` выдаёт новый `token` и `issued_at` (UTC). `DELETE` возвращает `{"status":"ok"}` и допускает повторный вызов. Все три операции используют `require_teacher_access` и возвращают `Cache-Control: no-store`, включая ошибки авторизации.
- `GET /api/integrations/me` принимает `X-Integration-Token` и возвращает `200 {"role":"teacher"}`. Без действующего токена ответ `401 {"detail":"Недействительный токен интеграции"}` одинаков при включённом и отключённом пароле, в том числе при запросе с одной cookie.
- Для MCP backend доступен по `http://backend-service:8000` во внешней сети `teachloom_network`. Миграция `20261225_0010` создаёт хранилище для хеша SHA-256 и времени выпуска. Перевыпуск атомарно заменяет запись.
- Добавлены роль MCP, маршрутизация и профиль проверок. Инструкция MCP и `mcp-smoke` входят в scope следующего исполнителя.

### Журнал

- 2026-12-25, проход 1. `make format`, `make lint`, `make test`, `uv run basedpyright` в backend → 0. 728 тестов, покрытие 99,09%, 0 ошибок и предупреждений типизации.
- `make be-build`, `make be-migrate`, `make be` и повторное создание backend-контейнера → 0. Alembic `current --check-heads` → `20261225_0010 (head)`. `/health` → 200, неизвестный путь → 404, `PUT /health` → 400, в OpenAPI нет 422.
- Живые запросы подтвердили 401 для управления токеном без авторизации и одинаковое поведение `/me` в обоих парольных режимах. После восьми конкурентных перевыпусков действовал один токен, в PostgreSQL сохранился один хеш. Отзыв вступил в силу сразу. Значения токенов отсутствовали в access logs и проверенных Sentry envelopes события и span.
- Frontend `/` → 200. Полный `npm run test:e2e` → 9 passed. При параллельном smoke презентаций отдельный запуск двух specs расписания дал 4 passed и таймаут 60 с в сценарии подробностей занятия. Последовательный повтор тех же specs → 5 passed за 43,8 с, сценарий подробностей прошёл за 9,2 с.
- Smoke презентаций → 0. `nginx -t` успешен, heartbeat JS → 200, `/_tl` и `/_tl/` → 404. Проверены девять проектов и 18 ответов с единственной вставкой heartbeat, BYPASS/MISS/HIT, пары пингов и сохранённые сессии, авторизация статистики, отзыв ссылки, сохранение пингов из Chromium и ограничение частоты 429.
- SHA256 обоих Makefile совпадает с baseline. HEAD сменился на внешний коммит `3d44896`, который затронул только brief 016. `git diff --check` для продукта и эксплуатационной документации чистый. Общая проверка diff отмечает исходные пустые строки в конце изменённых инструкций.

## MCP

### Итог

2026-12-25, проход 1. MCP готов к независимой проверке.

- Сервис использует официальный MCP SDK 2.4.1, Streamable HTTP без сессий и JSON-ответы. `whoami` с `readOnlyHint` возвращает `{"role":"teacher"}` через интеграционный API backend.
- Токен Bearer или `/t/<token>/mcp` передаётся в контексте вызова. Два параллельных вызова изолированы. Строковый `detail` backend передаётся как ошибка инструмента, таймаут записи не вызывает повтор.
- Compose поднимает MCP в `teachloom_network` на `127.0.0.1:8411`; выбран свободный локальный порт, так как 8811 занят. Порт настраивается через `MCP_PORT`. Backend доступен по `http://backend-service:8000`.
- Добавлены [инструкция](../instructions/mcp.md), [mcp-smoke](../../.agents/skills/mcp-smoke/SKILL.md) и адаптер Claude.

### Журнал

- `uv run ruff format --check .`, `uv run ruff check .`, `uv run basedpyright`, `uv run pytest` в MCP → 0. Типизация 0 ошибок и предупреждений, 17 тестов, покрытие 99,53%. Ruff клиента smoke → 0.
- `docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build --wait` → 0. После финальной пересборки MCP healthy.
- `uv run --project services/mcp-service .agents/skills/mcp-smoke/scripts/mcp_call.py --api-url http://127.0.0.1:8400 --mcp-url http://127.0.0.1:8411` → 0. Оба /health 200. Официальный клиент прошёл initialize, tools/list и whoami по Bearer и URL. Неверный, заменённый и отозванный токены отклонены в обоих режимах подключения. Тестовый токен отозван.
- Проверка журналов обоих контейнеров → 0. Тестовые токены и cookie отсутствуют, путь отображается как `/t/***/mcp`. Тест Sentry проверил сериализованные envelopes события и span с локальным транспортом без исходящих запросов.
- HEAD `3d448966d4949385b758d5fd84971f5ab274f3b5`, SHA256 обоих Makefile совпадают с итогом Router.

## Quality_gate

### Итог

2026-12-25, проход 1. **PASS (QG-FULL)**. Результаты получены независимым прогоном.

- Backend и MCP пересобраны, хеши Python-исходников в активных контейнерах совпадают с рабочим деревом. Оба `/health` вернули 200. Миграция `20261225_0010` применена, OpenAPI без 422.
- Управление токеном использует доступ преподавателя и `no-store`. При обоих режимах проверки пароля отсутствие токена, одна cookie и ошибочный токен дают 401 на `/api/integrations/me`. После восьми конкурентных выпусков действует ровно один токен и в БД одна строка с хешем.
- Официальный MCP-клиент прошёл `initialize → tools/list → tools/call whoami` по Bearer и URL. Ротация и отзыв вступили в силу без рестарта. Проверены изоляция вызовов, отсутствие повторной записи при таймауте, строковый `detail` и маскирование секретов в ответах, логах, событиях и span.
- Полный smoke backend, frontend и presentations-nginx пройден. HEAD `3d44896` отличается от baseline внешним коммитом только по brief 016. Оба Makefile совпали с baseline. Профильные инструкции, ссылки и CHANGELOG сверены.

### Журнал

- Backend `make format`, `make lint`, `make test`, `uv run basedpyright` → 0 → 728 тестов, покрытие 99,09%, ошибок и предупреждений типизации нет.
- MCP `uv run ruff format --check .`, `uv run ruff check .`, `uv run basedpyright`, `uv run pytest` → 0 → 17 тестов, покрытие 99,53%, ошибок и предупреждений типизации нет.
- `make be-build`, `make be-migrate`, `make be` и `docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build --wait` → 0 → Alembic `current --check-heads` на `20261225_0010 (head)`. Порты получены из Compose: API 8400, MCP 8411, frontend 3400, presentations 8480. Backend `GET /health` → 200, неизвестный путь → 404, `PUT /health` → 400.
- `mcp_call.py` с адресами Compose → 0 → реальный lifecycle, ошибки неверного, заменённого и отозванного токенов по обоим транспортам, маска `/t/***/mcp` и отсутствие тестовых токенов в журналах. Режим с отключённым паролем дополнительно проверен прямыми ASGI-запросами внутри собранного backend-контейнера с реальной БД и настройкой только текущего процесса. Конкурентный выпуск проверен живыми HTTP-запросами и запросом к PostgreSQL.
- Backend: локальный перехват сериализованных Sentry envelopes обычного и падающего запросов → 0 → токены и cookie отсутствуют в событиях и span. MCP: тесты с локальным транспортом → 0 → сериализованные события и span очищены.
- Frontend `GET /` → 200, `npm run test:e2e` → 0 → 9 passed. Сценарии `schedule.spec.ts` и `scheduleTemplates.spec.ts` → 0 → 5 passed.
- `nginx -t` и консольный smoke презентаций → 0 → 9 проектов и 18 HTML-ответов с heartbeat, BYPASS/MISS/HIT, 10 ссылок с парами пингов, статистика и правила доступа, пинги Chromium записаны, лимит 429 и отзыв 200/404/401 подтверждены. Первая попытка обмена билета использовала неверный адрес в проверочной команде, повтор через опубликованный nginx прошёл.
- `git diff --check` для продукта и эксплуатационных инструкций → 0. Общая команда отмечает лишние пустые строки в конце нескольких файлов ролей и проектных инструкций.
