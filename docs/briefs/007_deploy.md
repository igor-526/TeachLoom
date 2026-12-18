# Бриф: 007_deploy

## Общий контекст — владелец router
- Задача: `docs/tasks/007_deploy.md`; change: `007-deploy`.
- Область и согласованные с пользователем решения (2026-12-18):
  1. **База данных (уже выполнена первичная правка):** лишние ресурсы `teachloom-db`, `teachloom_network`, `teachloom_db_data` удалены; `eashesterikova-teachloom-db` (`postgres:17`, volume `eashesterikova_teachloom_db_data`, сеть `eashesterikova_teachloom_network`) пересоздан с публикацией строго `127.0.0.1:5100->5432/tcp` (в `~/infrastructure/.env` задан `EASHESTERIKOVA_EXPOSE_DB_PORT=5100`, права `0600`).
  2. **Схема портов и имён:** первый инстанс — `eashesterikova`, порты на `127.0.0.1` с шагом `+100` (`5100` DB, `8100` backend, `3100` frontend; следующие инстансы — `5200/8200/3200` и т. д.). Контейнеры: `<prefix>-teachloom-db`, `<prefix>-teachloom-backend`, `<prefix>-teachloom-migration`, `<prefix>-teachloom-frontend`. Сеть: `<prefix>_teachloom_network`.
  3. **Frontend API URL (`NEXT_PUBLIC_API_BASE_URL=auto`):** при `auto` (прокидывается в CI `--build-arg`) в браузере вычисляется `${protocol}//api.${hostname}` (без двойного `api.`, с явной ошибкой на SSR, `localhost` или IP-адресе). Явный URL и ошибка при пустом/отсутствующем значении сохраняются без изменений.
  4. **Системный Nginx и HTTPS:** все `nginx`-конфиги в системе (без Docker-контейнера `presentations-nginx`), один файл конфигурации на инстанс (`/etc/nginx/sites-available/eashesterikova.conf`, симлинк в `sites-enabled`) с 3 `server`-блоками: `teachloom.devil-on-the-wheel.ru` → `127.0.0.1:3100`, `api.teachloom.devil-on-the-wheel.ru` → `127.0.0.1:8100`, `tloom-pres.devil-on-the-wheel.ru` → логика `auth_request` из `.docker-compose/nginx/presentations.conf` и `/var/www/teachloom/401.html`. Два отдельных сертификата Let's Encrypt через `certbot --nginx` (`eashesterikova-app` для `teachloom` + `api.teachloom`, `eashesterikova-pres` для `tloom-pres`), чтобы не светить преподавательские домены в SAN презентаций.
  5. **Скрипт деплоя и манифест (только на сервере):** в `/home/loomupdate/scripts/` размещаются `deploy.sh` (работает с Docker напрямую без compose, `flock`, `docker pull` до остановки, одноразовая миграция `alembic -c alembic.ini upgrade head` с поддержкой `SKIP_MIGRATIONS=true`, healthcheck + откат на предыдущий image ID при ошибке, очистка dangling-образов), отдельный файл манифеста `instances.manifest` (список инстансов для автоматического обновления, по одному префиксу на строку, поддержка `#`-комментариев) и каталог `env/` (`<prefix>.deploy.env`, `<prefix>.backend.env` **без кавычек** из-за `docker run --env-file`, `<prefix>.frontend.env`). Права: каталог `0750`, `.env` — `0600`.
  6. **CI/CD workflow:** один файл `.github/workflows/deploy-release.yml` на `push` в `release` + `workflow_dispatch` (с опциональными `instance` и `tag`), `permissions: {}` по умолчанию, `concurrency: { group: deploy-release, cancel-in-progress: false }`. Параллельные `backend-check` + `frontend-check` → (только если обе успешны) параллельные `backend-build` + `frontend-build` (публикация в GHCR `ghcr.io/igor-526/teachloom-backend` и `ghcr.io/igor-526/teachloom-frontend`, теги `sha-<short>` и `release`, для frontend `--build-arg NEXT_PUBLIC_API_BASE_URL=auto`) → (только если обе успешны) `deploy` по SSH под `loomupdate` через встроенный `openssh-client`, отдельный ограниченный ключ `gha_loomupdate_ed25519` и Repository Secrets (`SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`).
  7. **Безопасность и `ufw`:** `ufw` с правилами allow для SSH-порта, `80/tcp`, `443/tcp`, `default deny incoming`, `default allow outgoing`; все опубликованные порты Docker (DB/backend/frontend) привязаны строго к `127.0.0.1`. `TEACHER_PASSWORD_HASH` в `eashesterikova.backend.env` оставить пустым (пользователь задаст сам через `make be-hash-password`), `SECRET_KEY` сгенерировать криптостойкий (не записывать в репо/логи). Swap не создавать (не запрашивался явно; зафиксировать как рекомендацию при добавлении 2-го инстанса).
  8. **Политика секретов (см. `openspec/specs/infra-docs/spec.md`):** в коммитируемых файлах (`openspec/**`, `docs/**`, `README.md`, `.github/**`) запрещены реальный IP сервера, нестандартный SSH-порт, email, пароли, приватные ключи и токены — использовать только SSH-алиасы (`tloom_teachloom`, `tloom_loomupdate`) и имена секретов. Детали сервера и отпечатки ключей фиксировать только в `.infra/docs/`.
  9. **Запреты:** оба `Makefile` (`Makefile`, `services/backend/Makefile`) — read-only; не архивировать change, не выполнять bump версии / release tag без отдельной команды.
  10. **Тест на `release`:** пользователь явно подтвердил («4. Да») план, включая первый тест на ветке `release` после проверок.
- Исходная база (2026-12-18):
  - `git rev-parse HEAD` (exit 0): `f6c1b30ac5e4fe3814e790cae7c624b5e373dc8a` (ветка `main`, `origin` → `git@github.com:igor-526/TeachLoom.git`, публичный).
  - `git status --porcelain=v1 -uall` (exit 0): чистое рабочее дерево.
  - `sha256sum` защищённых файлов (exit 0):
    - `Makefile` — `90a58342bce36f5c0a75eeaad66fcc6b67def219ce8406b3b543900064282615`
    - `services/backend/Makefile` — `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`
    - `.gitignore` — `ed194fd0eb333339e1a970d515e587c99e720f343d9e11e31027c86789cf8ee5`
    - `AGENTS.md` — `c241cb89066dece5f538bcf0c71811001dea1ef281e95755175d062f329d7630`
- Статус: в работе (`router → planner → backend → quality_gate`).

## Правила совместного заполнения
- Каждый агент дополняет только свою секцию, не перезаписывая чужие записи и старые проходы.
- Указывать фактические команды, exit code и результаты без секретов, IP и нестандартного SSH-порта.

## Router
### Проход 1 — 2026-12-18
- Маршрут: `router → planner → backend → quality_gate`.
- Read-only проверка baseline и `openspec list --json` выполнена (root `/srv/TeachLoom`, активных changes нет).
- Назначения и write scope:
  - `planner`: `openspec/changes/007-deploy/**`, секция `## Planner` в `docs/briefs/007_deploy.md`.
  - `backend`: `services/frontend/src/lib/config.ts`, `services/frontend/src/lib/config.test.ts`, `.github/workflows/deploy-release.yml`, `docs/instructions/deploy.md`, `docs/instructions/frontend.md`, `README.md`, `docs/CHANGELOG.md`, `.infra/docs/**` (gitignored), чекбоксы в `openspec/changes/007-deploy/tasks.md`, секция `## Backend` в `docs/briefs/007_deploy.md`, а также настройка сервера (`tloom_teachloom` / `tloom_loomupdate`) и GitHub Secrets `igor-526/TeachLoom`.
  - `quality_gate`: только чтение кода/diff + секция `## Quality_gate` в `docs/briefs/007_deploy.md`.
- Попытка делегирования через нативный инструмент `Task` вернула `Error: Subagents are unavailable in this client`. В соответствии с запретом скрывать блокеры и изображать независимый gate это зафиксировано явно; этапы `planner`, `backend` и финальные проверки выполняются последовательно в текущей сессии с полной фиксацией команд и exit code.
- Передача: `planner` (создать и провалидировать change `007-deploy`).

## Planner
### Проход 1 — 2026-12-18 (выполнено в основной сессии из-за недоступности субагентов)
- Прочитаны: `docs/tasks/007_deploy.md`, `openspec/config.yaml`, `openspec/specs/frontend-shell/spec.md`, `openspec/specs/infra-docs/spec.md`, `openspec/specs/projects-cicd/spec.md`, `services/frontend/src/lib/config.ts`, `services/frontend/src/lib/config.test.ts`, `.docker-compose/nginx/presentations.conf`, эталонный `deploy-projects.yml` из `igor-526/PresentationMaster`.
- Созданные артефакты OpenSpec (`openspec/changes/007-deploy/`):
  - `proposal.md`
  - `design.md`
  - `specs/frontend-shell/spec.md` (delta `MODIFIED` для `NEXT_PUBLIC_API_BASE_URL=auto`)
  - `specs/deploy-cicd/spec.md` (новая спецификация CI/CD, SSH, серверного `deploy.sh` + `instances.manifest`, системного `nginx` и `ufw`)
  - `tasks.md`
- Проверки OpenSpec:
  - `openspec new change 007-deploy` — exit 0.
  - `openspec validate 007-deploy --strict` — первый проход выявил 2 предупреждения о длине формулировок (>500 символов) в `deploy-cicd/spec.md` (exit 1); после сокращения текста требований повторный `openspec validate 007-deploy --strict` — exit 0 (`Change '007-deploy' is valid`).
  - `openspec status --change 007-deploy --json` — exit 0 (`isPlanningComplete: true`).
- Новые типы/сервисы в backend не вводятся; в `infra-docs` соблюдено правило отсутствия IP, нестандартного SSH-порта, email и секретов.
- Handoff `backend`: реализовать `tasks.md` (1.1–4.4), проверить frontend (`lint`, `typecheck`, `test`, `build`, rebuild локального контейнера), backend (`lint`, `test`, `basedpyright`), настроить сервер и GitHub Secrets, обновить документацию и `.infra/docs/`, затем провести первый тест на ветке `release`.

## Backend
### Проход 1 — 2026-12-18 (выполнено в основной сессии из-за недоступности субагентов)
- Изменённые/созданные файлы в репозитории:
  - `services/frontend/src/lib/config.ts` — добавлен режим `NEXT_PUBLIC_API_BASE_URL=auto` (вычисление `${protocol}//api.${hostname}` без дублирования `api.`, явные ошибки на SSR, `localhost`, IPv4/IPv6, хосте без точки и неподдерживаемом протоколе).
  - `services/frontend/src/lib/config.test.ts` — добавлены unit-тесты на все сценарии `auto` и существующее поведение.
  - `.github/workflows/deploy-release.yml` — единый workflow на `push` в `release` + `workflow_dispatch` (`instance`, `tag`), `permissions: {}`, `concurrency: deploy-release` (`cancel-in-progress: false`), 5-job DAG (`backend-check` + `frontend-check` → `backend-build` + `frontend-build` в GHCR с `NEXT_PUBLIC_API_BASE_URL=auto` и `org.opencontainers.image.source` → `deploy` по SSH через встроенный `openssh-client` и Repository Secrets).
  - `docs/instructions/deploy.md`, `docs/instructions/frontend.md`, `README.md`, `docs/CHANGELOG.md` (только секция «Не выпущено»).
  - `.infra/docs/deploy.md` и `.infra/docs/users-and-access.md` (gitignored; проверено `git check-ignore -v .infra/docs/deploy.md`).
- Сервер (`tloom_teachloom`, `tloom_loomupdate`) и GitHub Secrets:
  - БД `eashesterikova-teachloom-db`: удалены лишние `teachloom-db`, `teachloom_network`, `teachloom_db_data`; в `~/infrastructure/.env` установлен `EASHESTERIKOVA_EXPOSE_DB_PORT=5100` (`0600`), в `docker-compose.yml` привязка `127.0.0.1:${EASHESTERIKOVA_EXPOSE_DB_PORT}:5432`, контейнер пересоздан.
  - Создана отдельная SSH-пара `~/.ssh/gha_loomupdate_ed25519` (отпечаток `.pub` зафиксирован в `.infra/docs/`), добавлена в `/home/loomupdate/.ssh/authorized_keys` с ограничениями `no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty`, проверен вход `GHA_KEY_OK:loomupdate` (exit 0).
  - Установлены 5 Repository Secrets в `igor-526/TeachLoom`: `SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS` (host key сверен по отпечатку `ed25519`).
  - В `/home/loomupdate/scripts/` (`0750`) развёрнуты `deploy.sh` (`0750`), `instances.manifest` (`0640`, запись `eashesterikova`) и `env/` (`0700`) с `eashesterikova.{deploy,backend,frontend}.env` (`0600`, значения без кавычек; `SECRET_KEY` сгенерирован, `TEACHER_PASSWORD_HASH` оставлен пустым для ручной установки пользователем через `make be-hash-password`).
  - Системный `nginx`: `/var/www/teachloom/401.html`, `/etc/nginx/sites-available/eashesterikova.conf` (3 `server`-блока, 1 файл на инстанс, `location ^~ /.well-known/acme-challenge/`), `/etc/nginx/sites-available/00-default-drop.conf` (`return 444;`, штатный `default` отключён). Проверено чтение `/var/projects/eashesterikova/output` от `www-data` и `nginx -t`.
  - `ufw`: был уже активен с открытым SSH-портом; добавлены `80/tcp` и `443/tcp` (IPv4/IPv6), политика `default deny incoming`, `default allow outgoing`, `deny routed`.
  - `certbot --nginx`: выпущены два отдельных ECDSA-сертификата (действительны до 2027-03-18) — `eashesterikova-app` (`teachloom.devil-on-the-wheel.ru`, `api.teachloom.devil-on-the-wheel.ru`) и `eashesterikova-pres` (`tloom-pres.devil-on-the-wheel.ru`). `certbot.timer` активен; `certbot renew --dry-run` — exit 0 (оба успешны). Временные файлы `/tmp/tloom_root_*` удалены.
- Проверки и exit code:
  - `cd services/frontend && npm run lint && npm run typecheck && npm test && npm run build` — exit 0 (20 test files, 101 tests passed).
  - `make fe-build && make fe` — exit 0 (`0.0.0.0:3400`).
  - `make -C services/backend lint && make -C services/backend test && (cd services/backend && uv run ruff check . && uv run ruff format --check . && uv run basedpyright)` — exit 0 (169 passed, coverage 99.63%, ruff/mypy/flake8/basedpyright: 0 errors).
  - `bash -n ~/scripts/deploy.sh` (на `tloom_loomupdate`) — exit 0 (`SYNTAX_OK`).
  - `python3 -c "import yaml; yaml.safe_load(open('.github/workflows/deploy-release.yml'))"` — exit 0 (`YAML_OK`).
  - `sha256sum Makefile services/backend/Makefile .gitignore AGENTS.md` — все 4 суммы совпадают с baseline.
  - Скан утечек IP/нестандартного SSH-порта/email/ключей в коммитируемых файлах — 0 новых совпадений.
  - Предварительный HTTPS-запрос `https://tloom-pres.devil-on-the-wheel.ru/` — HTTP `404` (ожидаемо).
- Риски: `TEACHER_PASSWORD_HASH` пока пуст (авторизация преподавателя выключена до установки хеша); swap не создавался (рекомендуется 2 GiB при добавлении 2-го инстанса).
- Далее: коммит и первый тест деплоя на ветке `release` (пункт 4.4 `tasks.md`).

## Quality_gate
