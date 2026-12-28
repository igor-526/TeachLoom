# 020. Интеграция MCP в настройках и подключение клиентов

## Router

### Итог

Пользователь поручил подготовить OpenSpec и приступить к реализации.
Baseline `c940c6256680cad3e2d3c3ed099890594f3af4d8`, рабочее дерево чистое.
Выпуск и промышленное развёртывание — отдельные действия.

### Журнал

Назначен planner для подготовки OpenSpec и handoff QG-FULL.

SHA-256 baseline:
- `Makefile` — `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`
- `services/backend/Makefile` — `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`
- `services/backend/.env` — `ef7736c0449a3ec599f0a268578d48917349816f484d96fec8ef7d8e7bd72519`

## Handoff

- role: backend (UI и workflow) и mcp (стенд и подключение), затем quality_gate. Подготовка параллельна, общие проверки последовательно, сквозной smoke после итога backend.
- task: `docs/tasks/020_mcp_settings_and_release.md`, реализация до проверки, выпуск и промышленный деплой требуют отдельной команды.
- profile: QG-FULL.
- openspec: `add-mcp-settings-and-release`, `openspec/changes/add-mcp-settings-and-release/`, proposal.md, specs/*/spec.md, design.md, tasks.md. status --json → 0, 4/4 done. validate --type change --strict --no-interactive → 0.
- write_scope backend: `services/frontend/**`, `.docker-compose/docker-compose.frontend.yml` при необходимости, `.github/workflows/deploy-release.yml`, docs/instructions/{frontend,deploy}.md, docs/CHANGELOG.md «Не выпущено», секция Backend, отметки tasks.md 1–2.
- write_scope mcp: `services/mcp-service/**`, `.docker-compose/docker-compose.mcp.yml`, docs/instructions/mcp.md, .agents/skills/mcp-smoke/** по необходимости, секция MCP, отметки tasks.md 3 после backend.
- write_scope quality_gate: только секция Quality_gate.
- read_scope: задача, все артефакты выше, затронутые пути обеих ролей, их инструкции, brief Handoff и итоги, openspec/specs/{teacher-integration-token,mcp-service,calendar-status-settings,deploy-cicd}/spec.md.
- read_scope: services/backend/src/{api/auth.py,core/schemas/api,core/services/integration_token_service.py}, Dockerfile и проверки сервисов, .docker-compose/docker-compose.*.yml, Makefile, инструкции backend, smoke, agents и профильные skills, для gate весь diff задачи.
- skip: архив OpenSpec, посторонние задачи, реальные секреты. Оба Makefile read-only.
- acceptance UI: независимые карточки /settings, создание и сортировка статусов, GET/POST/DELETE /auth/integration-token, дата и маска, подтверждения, предупреждение, копирование, очистка при скрытии и уходе, URL и Bearer с заполнителями.
- acceptance deploy: три проверки → три сборки с sha-<short> и release → deploy, образ teachloom-mcp. Описать deploy.sh на хосте, сеть и env экземпляра, loopback, запуск, health, откат, HTTPS на домене API, Host/Origin, Authorization, отсутствие кэша и секретов в логах.
- acceptance mcp: пункты приёмки 2–3 задачи через реальный клиент с URL из UI на публичном HTTPS-стенде, очистка тестовых записей, сверка журналов. Выделенный тестовый экземпляр для замены токена.
- verify backend: make format, make lint, make test, uv run basedpyright из backend, make be-build, make be, /health, полный smoke. Проверить YAML и DAG, nginx -t. Передать HTTP-контракт, Docker-адрес и статус миграций.
- verify frontend: npm run lint, npm run typecheck, npm test, npm run build, из корня make fe-build и make fe, проверить порт и выполнить npm run test:e2e из frontend.
- verify mcp: uv run ruff format --check ., uv run ruff check ., uv run basedpyright, uv run pytest из services/mcp-service. docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build --wait, оба /health, mcp-smoke и приёмка выше.
- verify gate: независимый QG-FULL по профилю, включая OpenSpec, итоговый diff, сборки и smoke после последних правок.
- baseline: `c940c6256680cad3e2d3c3ed099890594f3af4d8`, чистый, контрольные суммы в Router.

## Planner

### Итог

2026-12-28, проход 1. Готова передача backend и mcp. Дельты согласуют прежние ограничения на единственный раздел настроек и пять jobs с задачей 020. API и миграции уже покрыты 017. Для публичных путей MCP выбран домен API экземпляра, для локального стенда порт 8411.

2026-12-28, проход 2, завершение по поручению «Синхронизируй, архивируй, коммить» после PASS QG-FULL без замечаний. Дельты синхронизированы в `openspec/specs/{calendar-status-settings,deploy-cicd,mcp-settings-ui}/spec.md`, изменение архивировано в `openspec/changes/archive/2026-12-28-add-mcp-settings-and-release/`. Версия не выпускалась, запись CHANGELOG остаётся в «Не выпущено». Один обычный commit в текущей ветке без tag, push и деплоя. Не выполнены и требуют отдельной команды: выпуск версии, промышленный деплой.

### Журнал

- `openspec status --change add-mcp-settings-and-release --json` → 0 → все четыре артефакта done.
- `openspec validate add-mcp-settings-and-release --type change --strict --no-interactive` → 0 → изменение валидно.
- Проход 2. PASS в `## Quality_gate` по текущему Handoff, открытых замечаний нет. Весь dirty diff от чистого baseline `c940c62` относится к 020.
- `openspec list --json` → 0 → одно активное изменение, 10/10 задач; `openspec status --change add-mcp-settings-and-release --json` → 0 → 4/4 done; `openspec instructions archive|specs --change add-mcp-settings-and-release --json` → 0 → правил и lifecycle нет.
- Синхронизация: `calendar-status-settings` — MODIFIED «Экран настроек» (независимые разделы статусов и MCP, сценарий «Недоступен один раздел»); `deploy-cicd` — MODIFIED «Единый CI/CD workflow…» (7 jobs, mcp-check/mcp-build, образ teachloom-mcp) и «Мультиинстансный деплой…» (`<prefix>.mcp.env`, два сценария MCP), ADDED «Проксирование MCP»; `mcp-settings-ui` — новая спека, Purpose из дельты, 4 требования. Сверка скриптом: 8/8 блоков совпадают с дельтами, заголовков дельт в `openspec/specs` нет.
- После синхронизации `openspec validate --specs --strict` → 0 → 33 passed, 0 failed.
- Архив: коллизии нет, `mv openspec/changes/add-mcp-settings-and-release openspec/changes/archive/2026-12-28-add-mcp-settings-and-release` → 0, `.openspec.yaml` перенесён; `openspec list --json` → 0 → активных изменений нет; `openspec validate --specs --strict` → 0 → 33 passed, 0 failed.
- Перед коммитом: SHA-256 `Makefile`, `services/backend/Makefile`, `services/backend/.env` совпадают с Router, оба Makefile без изменений, `.env` игнорируется; `docs/briefs/logs/*.log` игнорируются; поиск секретов в diff и новых файлах — только ссылки на secrets, заполнители и фиктивные токены тестов. `description` в `.agents/skills/mcp-smoke/SKILL.md` в 020 не менялся, зеркало `.claude/skills/mcp-smoke/SKILL.md` не трогалось; его description короче канонического и без упоминания журналов — расхождение существовало до 020.
- Коммит: `git add -A` → состав проверен `git diff --cached --stat` → `git commit` без `--no-verify`; hash в ответе роутеру.

## Backend

### Итог

2026-12-28, проход 1. Пункты tasks.md 1.1–2.3 выполнены, блокеров нет. На /settings две независимые карточки: `CalendarStatusSettings` и `McpSettings`. Хук `useIntegrationToken` очищает секрет при скрытии, `pagehide` и размонтировании и не пишет его в URL, хранилище, кэш или уведомления. Workflow содержит 7 jobs: три проверки, три сборки с `sha-<short>` и `release` и deploy. Образ MCP — `ghcr.io/<owner>/teachloom-mcp`.

- HTTP-контракт для mcp (без изменений с 017): `GET|POST|DELETE /auth/integration-token` по cookie `access_token` при включённой защите; `GET /api/integrations/me` → `200 {"role":"teacher"}` с заголовком `X-Integration-Token`, иначе `401 {"detail":"Недействительный токен интеграции"}`. Ответы с `Cache-Control: no-store`.
- Docker-адрес backend: `http://teachloom-backend-service:8000` (host `127.0.0.1:8400`), на проде `http://<prefix>-teachloom-backend:8000` в сети экземпляра.
- Миграции: новых нет, head `20261225_0010`, `alembic current --check-heads` → 0.
- Адрес MCP в UI: `NEXT_PUBLIC_MCP_BASE_URL`, иначе origin API (`auto` → `https://api.<домен>`), для loopback API — `http://127.0.0.1:8411`.
- Риски для gate: `nginx -t` фрагмента deploy.md проверен в одноразовом `nginx:1.27-alpine` (на хосте nginx нет); серверный `deploy.sh` не проверялся — он хранится на хосте. Матрица presentations-nginx из smoke.md выполнена в базовой части, т.к. задача её не затрагивает.

### Журнал

- frontend: `npm run lint` → 0; `npm run typecheck` → 0; `npm test` → 0, 52 файла, 382 теста; `npm run build` → 0.
- корень: `make fe-build` → 0; `make fe` → 0, контейнер пересоздан, `127.0.0.1:3400/` и `/settings` → 200.
- frontend: `npm run test:e2e` → 0, 10/10, включая `settings.spec.ts` (оба блока, статусы, выпуск, копирование, скрытие, отмена, перевыпуск, отзыв) и сценарий статусов из `schedule.spec.ts`.
- `deploy-release.yml`: PyYAML → 0, 7 jobs, все `needs` существуют, сборки зависят от трёх проверок, deploy — от трёх сборок, контексты `services/{backend,frontend,mcp-service}`, теги единые.
- nginx: `docker exec teachloom020-nginx nginx -t` → 0; фрагмент deploy.md в TLS server с `include` → `nginx -t` → 0.
- backend: `make format` → 0 без изменений; `make lint` → 0; `make test` → 0, 742 passed, coverage 99%; `uv run basedpyright` → 0 ошибок.
- `make be-build` → 0; `make be` → 0, контейнер healthy.
- smoke 2026-12-28 11:47 MSK, адрес из `docker compose port` (8400): `/health` → 200 ok; `/non-existent` → 404; `PUT /health` → 400; `backend-migration` → 0; check-heads → 0; frontend `/` → 200; presentations-nginx `nginx -t` → ok, heartbeat → 200, `/_tl` и `/_tl/` → 404; MCP `/health` → 200.
- smoke токена (защита включена): выпуск без cookie → 401; `me` без токена, с неверным и только с cookie → 401; статус до → пустой; выпуск → `me` 200, `no-store`; перевыпуск → старый 401, новый 200; `DELETE` дважды → 200 ok; после отзыва → 401, статус пустой. Секрет в журнале backend — 0 совпадений.
- vitest под нагрузкой CPU: в `SettingsScreen.test.tsx` и `ScheduleTemplatesScreen.test.tsx` лимит 15 000 мс через `describe(..., { timeout: 15_000 }, ...)` (3 блока, 15 тестов), общий `testTimeout` не менялся. frontend: `npm run lint` → 0; `npm run typecheck` → 0; vitest двух файлов → 0, 15/15; `npm test` → 0, 52 файла, 382 теста.

## MCP

### Итог

2026-12-28, проход 1. Пункты tasks.md 3.1–3.4 выполнены, блокеров нет. Код MCP-сервиса не менялся.

- Правки: `docs/instructions/mcp.md` (подключение из UI, ссылка и Bearer с заполнителями, домен примера как в deploy.md, Host с портом и коды отказа 421/403, сквозная проверка); `mcp_call.py` и SKILL.md mcp-smoke — опции `--ca-file`, `--backend-container`, `--mcp-container` для HTTPS-стенда.
- 3.2: ruff format/check, basedpyright, pytest (57, покрытие 99,81%) → 0; контейнер healthy, оба /health 200; штатный mcp-smoke → exit 0 локально и через HTTPS-стенд.
- 3.1: mcp.md, фрагмент deploy.md и nginx стенда согласованы по Host, Origin, Authorization, no-store и журналам; поведение подтверждено запросами. Замечаний к deploy.md и frontend нет.
- 3.3–3.4: UI → клиент по скопированной ссылке → данные совпали с API, записи удалены; отмена, перевыпуск и отзыв действуют сразу для ссылки и Bearer; секретов в журналах нет.
- Ограничение: стенд локальный — nginx с TLS на `127.0.0.1:8443` и самоподписанным сертификатом; клиент — Python MCP SDK, не настольное приложение. Публичный домен, системный nginx хоста и серверный `deploy.sh` не проверялись.
- Скрипты сквозного прогона находятся вне репозитория и в него не добавлены. Не выполнялись: архив OpenSpec, commit, tag, выпуск.

### Журнал

- Сквозной прогон 3.3–3.4 2026-12-28 12:20 MSK на стенде `teachloom020-*` (nginx с TLS `https://127.0.0.1:8443`, backend, mcp, frontend, db), клиент — Python MCP SDK (streamable HTTP), браузер — Playwright Chromium. Скрипты вне репозитория: `/tmp/teachloom020-e2e/{ui.mjs,e2e.py}`. До прогона остатков 0, токен не выпущен.
- UI: на /settings обе карточки, примеры `https://127.0.0.1:8443/t/<token>/mcp` и `/mcp`; выпуск, копирование ссылки и токена, скрытие; после обновления дата и маска `/t/••••••/mcp`; секрета нет в DOM, хранилище и адресе.
- 3.3 по ссылке из UI: `whoami` → teacher; ученик, группа и членство созданы, MCP и обычный API совпадают; занятие создано, перенесено (15:00–16:30 MSK → 12:00–13:30Z), статус и многострочный комментарий сохранены без изменения других полей, `list_calendar_events` и `get_calendar_event` совпадают с API; занятие, группа и ученик удалены, API возвращает 404 и пустой поиск.
- 3.4: отмена перевыпуска и отзыва → ссылка и Bearer ok; перевыпуск → новый токен, прежний сразу отклонён по ссылке и Bearer, новый ok; отзыв → оба токена отклонены обоими способами, UI снова предлагает «Создать токен».
- Журналы с начала прогона: браузер 102 записи, pageerror 0; nginx 127 строк, backend 49, mcp 85 (`/t/***/mcp` 36), frontend 0 — совпадений с токенами и паролем 0. Итог `E2E: OK`, exit 0.
- После прогона: учеников, групп и занятий E2E — 0, токен стенда `configured=False`.
- 3.2, 2026-12-28 в этой сессии из `services/mcp-service`: `uv run ruff format --check .` → 0 (40 файлов); `uv run ruff check .` → 0; `uv run basedpyright` → 0, 0 ошибок; `uv run pytest` → 0, 57 passed, покрытие 99,81%.
- `docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build --wait` → 0, `teachloom-mcp-service` healthy; backend `127.0.0.1:8400/health` → 200, MCP `127.0.0.1:8411/health` → 200.
- `.agents/skills/mcp-smoke/scripts/mcp_call.py`: `ruff format --check` и `ruff check` с конфигом mcp-service → 0.
- Штатный mcp-smoke (`--api-url` 8400, `--mcp-url` 8411) → exit 0: /health, initialize/tools/list/whoami по Bearer и ссылке, календарь 019 приёмки 1–4, ученики и группы приёмки 1–3, ротация, отзыв, секретов в журналах нет, путь `/t/***/mcp`.
- Тот же smoke через HTTPS-стенд (`https://127.0.0.1:8443` для обоих адресов, `--ca-file`, контейнеры `teachloom020-*`) → exit 0; `/mcp-health` стенда → 200. После прогона остатков 0, токен стенда `configured=False`.
- 3.1: nginx стенда и фрагмент deploy.md передают `Host $http_host`, `Origin` и `Authorization`, отключают `proxy_cache` и буферизацию, ставят `Cache-Control: no-store` на `/mcp` и `/t/`, не пишут URI (стенд — `log_format` из метода и статусов, deploy.md — `access_log off`, оба `error_log /dev/null crit`). На стенде в `MCP_ALLOWED_HOSTS` нужен `127.0.0.1:8443`, в deploy.md для порта 443 — домен API. deploy.md дополнительно сбрасывает Cookie и Referer и скрывает Cache-Control upstream.
- Запросы к стенду с неверным Bearer: без Origin и с разрешённым Origin → 200, чужой Origin → 403, чужой Host → 421 (и на 8411); `/mcp` и `/t/<пробный>/mcp` → `Cache-Control: no-store`. В журнале nginx только метод и статусы, в журнале MCP пробного токена нет.
- Правки 3.1: в mcp.md домен примера `api.example.org` заменён на `api.example.com` как в deploy.md, для `MCP_ALLOWED_HOSTS` описан Host с портом и отказ 421, для `MCP_ALLOWED_ORIGINS` — отказ 403. В SKILL.md mcp-smoke описаны опции HTTPS-стенда и проверка /health MCP на общем домене.
- Скрипты 3.3–3.4 (вне репозитория, секреты только в памяти): `ui.mjs` управляет Chromium через Playwright — вход, /settings, выпуск, копирование ссылки и токена из буфера, скрытие, проверка DOM, хранилища и адреса, диалоги перевыпуска и отзыва с отменой и подтверждением, поиск секретов в журнале браузера и `docker logs` четырёх контейнеров. `e2e.py` — клиент Python MCP SDK: режим `scenario` выполняет 3.3 по ссылке из UI со сверкой через обычный API и очисткой в `finally`, `check` вызывает `whoami` по ссылке и Bearer и сравнивает с ожиданием, `leftovers` считает остатки E2E и состояние токена стенда.

## Quality_gate

### Итог

2026-12-28, QG-FULL — **PASS**, замечаний нет. Пройдены этапы 1–3 и delta-gate после правки лимита времени тестов. PASS не разрешает завершение, архив OpenSpec, commit, tag, выпуск и промышленный деплой — для них нужна отдельная команда.

Риски:
- e2e MCP (3.3–3.4) проверен только на локальном стенде `https://127.0.0.1:8443` с самоподписанным сертификатом, клиент — Python MCP SDK. Публичный домен API, системный nginx хоста и серверный `deploy.sh` не проверялись; фрагмент nginx из deploy.md проверен `nginx -t` в одноразовом контейнере.
- `ShareProjectModal.test.tsx` под нагрузкой CPU может падать по таймауту 5000 мс, после чего ввод перетекает в следующий тест. Вне scope 020.
- Лимит 15 000 мс задан только в `SettingsScreen.test.tsx` и `ScheduleTemplatesScreen.test.tsx`; прочие экранные тесты при параллельных тяжёлых прогонах могут превышать общий лимит 5000 мс.

### Журнал

- Этап 1, 2026-12-28. `openspec status --change add-mcp-settings-and-release --json` → 0 → 4/4 done; `openspec validate ... --type change --strict --no-interactive` → 0 → valid. SHA-256 `Makefile`, `services/backend/Makefile`, `services/backend/.env` совпадают с Router. HEAD = `c940c62`, тегов и commit нет. Изменения только в write_scope backend и mcp (`.agents/skills/mcp-smoke/**`, mcp.md — mcp), `openspec/specs` без правок, CHANGELOG — одна строка в «Не выпущено», версии в package.json/pyproject не менялись. Вывод — `docs/briefs/logs/020_gate.log`.
- Этап 2, ревью diff против дельт и приёмки 020 → замечаний нет. `SettingsScreen` состоит из независимых `CalendarStatusSettings` и `McpSettings` с собственными хуками и ошибками. Перевыпуск и отзыв идут через `modal.confirm` с предупреждением. Секрет только в state `useIntegrationToken`, очищается при скрытии, `pagehide` (`flushSync`, bfcache) и размонтировании. Запросы с `cache: "no-store"` и `notify: false`, ошибка Zod не несёт ответ. В `src` нет console, storage, pushState и телеметрии. Примеры и Bearer с `<token>`, маска `/t/••••••/mcp`. Workflow: 7 jobs, `mcp-check` и `mcp-build` → `ghcr.io/<owner>/teachloom-mcp`, теги `sha-<short>` и `release` у трёх образов. deploy.md: сеть экземпляра, `127.0.0.1:MCP_PORT`, nginx Host/Origin/Authorization, no-store, `access_log off` и `error_log /dev/null`, health и откат. Переменные примера env совпадают с `mcp-service/src/settings.py`. У backend нет маршрутов `/t/` и `/mcp`.
- Этап 3, frontend (services/frontend): `npm run lint` → 0; `npm run typecheck` → 0; `npm run build` → 0, маршрут `/settings` собран. `npm test`: первый прогон параллельно с тестами backend и MCP → 1, 18 из 382 с `TestTimeoutError 5000ms` в 11 файлах; второй одиночный → 1, 4 таймаута (`ShareProjectModal`, `ScheduleTemplatesScreen`, `SettingsScreen`), load average 16 на 16 ядрах; падавшие 6 файлов отдельно → 0, 28/28; третий полный → 0, 52 файла, 382/382. Нестабильность по таймауту — риск, не дефект задачи.
- Этап 3, backend (services/backend): `make lint` → 0; `make test` → 0, 742 passed, покрытие 99,00%; `uv run basedpyright` → 0 ошибок.
- Этап 3, mcp (services/mcp-service): `uv run ruff format --check .` → 0, 40 файлов; `uv run ruff check .` → 0; `uv run basedpyright` → 0 ошибок; `uv run pytest` → 0, 57 passed, покрытие 99,81%.
- Этап 3, пересборка из корня: `make be-build`, `make be`, `make fe-build`, `make fe`, `docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build --wait` → 0; все слои CACHED, контейнеры не пересоздавались — запущенные образы соответствуют текущему дереву (frontend собран 11:44 MSK после последней правки 10:36 MSK).
- Этап 3, smoke 2026-12-28 12:55 MSK, адреса из `docker compose port`: backend `127.0.0.1:8400/health` → 200 ok; `/non-existent` → 404; `PUT /health` → 400; `backend-migration` → 0; `current --check-heads` → 0, head `20261225_0010`; frontend `127.0.0.1:3400/` и `/settings` → 200; MCP `127.0.0.1:8411/health` → 200 ok; presentations-nginx `nginx -t` → ok, `/_tl/heartbeat.js` → 200, `/_tl` и `/_tl/` → 404.
- Delta-gate, 2026-12-28 13:20 MSK. После этапа 3 изменились только `SettingsScreen.test.tsx`, `ScheduleTemplatesScreen.test.tsx` и brief. Новое в diff — `{ timeout: 15_000 }` вторым аргументом в `describe` «Статусы занятий в календаре», «Порядок статусов» и «ScheduleTemplatesScreen», остальные строки `SettingsScreen.test.tsx` — прежние правки 020. Общий конфиг vitest, `package.json` и `openspec/specs` без правок. SHA-256 `Makefile`, `services/backend/Makefile`, `services/backend/.env` совпадают с Router, HEAD = `c940c62`, тегов и commit нет.
- Delta-gate, frontend (services/frontend), без параллельных прогонов backend и MCP, load average 2,3–6,5: `npm run lint` → 0; `npm run typecheck` → 0; `npm test` → 0, 52 файла, 382/382; повтор `npm test` → 0, 382/382; `npm run test:e2e` → 0, 10/10, включая `settings.spec.ts`. Правка затрагивает только тесты, поэтому сборки, контейнеры, проверки backend и MCP и smoke этапа 3 остаются в силе. Вывод — `docs/briefs/logs/020_gate.log`.
- Вердикт QG-FULL — PASS, риски в «Итог».
