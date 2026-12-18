## Context

Репозиторий `igor-526/TeachLoom` является публичным. Все три домена первого инстанса (`teachloom.devil-on-the-wheel.ru`, `api.teachloom.devil-on-the-wheel.ru`, `tloom-pres.devil-on-the-wheel.ru`) направлены на сервер. База данных `eashesterikova-teachloom-db` (`postgres:17`) уже развёрнута под `teachloom` в `~/infrastructure/docker-compose.yml` в сети `eashesterikova_teachloom_network` с публикацией `127.0.0.1:5100->5432/tcp`.

## Goals / Non-Goals

**Goals:**
- Переиспользовать единый образ frontend и backend для произвольного числа инстансов TeachLoom.
- Гарантировать атомарную блокировку деплоя в CI при падении любой проверки или сборки одного из модулей.
- Обновлять все активные инстансы одной командой через отдельный манифест рядом со скриптом без использования `docker compose` под `loomupdate`.
- Изолировать порты БД, backend и frontend на `127.0.0.1` (так как Docker обходит `ufw`) и защитить сервер правилами `ufw`.
- Выпускать отдельный TLS-сертификат для домена презентаций, чтобы домены преподавателя не попадали в его SAN.

**Non-Goals:**
- Изменение кода backend, API-контрактов, схемы БД или CORS-механизма FastAPI.
- Хранение `deploy.sh` или `.env`-файлов в git-репозитории.
- Мультиинстансность по разным URL-путям на одном домене (используются только отдельные домены/поддомены).
- Настройка swap и мониторинга/бэкапов БД.

## Decisions

### 1. Режим `NEXT_PUBLIC_API_BASE_URL=auto` во frontend
В `services/frontend/src/lib/config.ts` (`getApiBaseUrl`):
- Если `NEXT_PUBLIC_API_BASE_URL` пусто или отсутствует — по-прежнему выбрасывается явная ошибка.
- Если после `.trim()` значение равно `"auto"` (регистронезависимо):
  - Проверяется наличие `window.location` (опционально инъектируется для тестов через второй параметр или читается из `globalThis.window`). При отсутствии (`SSR`) выбрасывается ошибка.
  - Извлекаются `protocol` (`http:` или `https:`) и `hostname` (в нижнем регистре, без скобок IPv6).
  - Если `hostname` равен `localhost`, `localhost.localdomain`, не содержит точку, является IPv4 (`^\d{1,3}(\.\d{1,3}){3}$`) или содержит `:` (IPv6) — выбрасывается явная ошибка.
  - Если `hostname` уже начинается с `api.`, используется `${protocol}//${hostname}`, иначе `${protocol}//api.${hostname}`.
- В остальных случаях возвращается исходное значение без завершающих `/`.

`https://teachloom.devil-on-the-wheel.ru` и `https://api.teachloom.devil-on-the-wheel.ru` являются same-site cross-origin (общий eTLD+1 и `https`), поэтому host-only cookie (`access_token`, `refresh_token`) с `HttpOnly`, `SameSite=Lax`, `Secure` (при `DEBUG=false`), `Path=/` работают при `credentials: "include"` и `CORS_ORIGINS=https://teachloom.devil-on-the-wheel.ru` без изменений в backend.

### 2. Единый CI/CD workflow (`.github/workflows/deploy-release.yml`)
Один файл вместо двух позволяет нативно выразить барьер синхронизации через `needs`:
- `permissions: {}` на уровне workflow; `contents: read` и `packages: write` выдаются точечно только `backend-build` и `frontend-build`.
- `concurrency: { group: deploy-release, cancel-in-progress: false }`.
- Триггеры: `push` в `branches: [release]` и `workflow_dispatch` (inputs: `instance` — опциональное имя префикса, `tag` — опциональный тег, по умолчанию `release`).
- `backend-check`: Python `3.15.3`, `uv` `0.13.17`, `uv sync --locked`, затем `ruff check .`, `ruff format --check .`, `mypy src tests`, `flake8 src tests`, `basedpyright`, `pytest -m "not infrastructure"`.
- `frontend-check`: Node `26`, `npm ci`, затем `npm run lint`, `npm run typecheck`, `npm test`.
- `backend-build` (`needs: [backend-check, frontend-check]`): Buildx, логин в `ghcr.io` через `GITHUB_TOKEN`, сборка `services/backend/Dockerfile`, пуш `ghcr.io/igor-526/teachloom-backend:sha-<short>` и `:release`.
- `frontend-build` (`needs: [backend-check, frontend-check]`): то же для `services/frontend/Dockerfile` с `--build-arg NEXT_PUBLIC_API_BASE_URL=auto`.
- `deploy` (`needs: [backend-build, frontend-build]`): `timeout-minutes: 10`, встроенный `openssh-client`, временные ключ и `known_hosts` в `$RUNNER_TEMP` с `0600` и очисткой в `trap`, `StrictHostKeyChecking=yes`, `IdentitiesOnly=yes`, `BatchMode=yes`. Вызывает `/home/loomupdate/scripts/deploy.sh` с переданным тегом (`sha-<short>` на `push` или input `tag` на `workflow_dispatch`) и `--all` (или `--instance <name>`).

### 3. Схема портов, имён и серверный `deploy.sh`
Шаг портов `+100` на инстанс (строго на `127.0.0.1`):
- `eashesterikova`: DB `5100`, backend `8100`, frontend `3100`, сеть `eashesterikova_teachloom_network`.
- Контейнеры: `<prefix>-teachloom-db`, `<prefix>-teachloom-backend`, `<prefix>-teachloom-migration`, `<prefix>-teachloom-frontend`.

Структура `/home/loomupdate/scripts/` (права `0750`, `env/` — `0700`, `env/*.env` — `0600`):
- `deploy.sh` — исполняемый скрипт (`0750`), работает с Docker напрямую без compose:
  - Блокировка `flock` (`/tmp/teachloom-deploy.lock`).
  - Режимы: `--all` (читает `instances.manifest`, игнорируя пустые строки и `#`-комментарии) и `--instance <prefix>`; опционально `--tag <tag>`.
  - Предварительно проверяет валидность конфигов, существование Docker-сети, `PROJECTS_PATH` и `env`-файлов.
  - Делает `docker pull` обоих образов **до** остановки работающих контейнеров.
  - Сохраняет текущие `Image` ID работающих контейнеров для отката.
  - Запускает одноразовый контейнер миграций `<prefix>-teachloom-migration` (`-w /app/src`, `alembic -c alembic.ini upgrade head`, пропускает при `SKIP_MIGRATIONS=true`). При ошибке прекращает обновление инстанса без остановки backend.
  - Пересоздаёт `<prefix>-teachloom-backend` (`-p 127.0.0.1:${BACKEND_PORT}:8000`, `-v ${PROJECTS_PATH}:${PROJECTS_PATH}:ro`, `--restart unless-stopped`, продакшн-`CMD` из образа без `--reload`). Ждёт `http://127.0.0.1:${BACKEND_PORT}/health` (HTTP 200); при ошибке печатает хвост логов и откатывает контейнер на предыдущий image ID.
  - Пересоздаёт `<prefix>-teachloom-frontend` (`-p 127.0.0.1:${FRONTEND_PORT}:3400`, `--restart unless-stopped`). Ждёт HTTP-ответ от `http://127.0.0.1:${FRONTEND_PORT}/`; при ошибке откатывает на предыдущий image ID.
  - После успешного обновления удаляет dangling-образы (`docker image prune -f`).
- `instances.manifest` — список префиксов инстансов для `--all` (один префикс на строку, `#`-комментарии).
- `env/<prefix>.deploy.env` — метаданные инстанса (`PREFIX`, `DOCKER_NETWORK`, `BACKEND_IMAGE`, `FRONTEND_IMAGE`, `BACKEND_PORT`, `FRONTEND_PORT`, `PROJECTS_PATH`, `BACKEND_ENV_FILE`, `FRONTEND_ENV_FILE`).
- `env/<prefix>.backend.env` — переменные окружения backend **без кавычек** (так как `docker run --env-file` не снимает кавычки и не интерполирует `$`).
- `env/<prefix>.frontend.env` — `PORT=3400`, `HOSTNAME=0.0.0.0`.

### 4. Системный Nginx, HTTPS и `ufw`
- Один файл `/etc/nginx/sites-available/eashesterikova.conf` (симлинк в `/etc/nginx/sites-enabled/`), содержащий 3 `server`-блока:
  1. `teachloom.devil-on-the-wheel.ru` → `proxy_pass http://127.0.0.1:3100;`
  2. `api.teachloom.devil-on-the-wheel.ru` → `proxy_pass http://127.0.0.1:8100;` (CORS-заголовки не дублируются, их выставляет FastAPI)
  3. `tloom-pres.devil-on-the-wheel.ru` → перенесённая логика `auth_request` из `.docker-compose/nginx/presentations.conf` (`/_auth/verify` → `http://127.0.0.1:8100/project-accesses/verify`, `/_auth/teacher` → `http://127.0.0.1:8100/teacher-entry/exchange`, запрет `/`, `/index.html`, `meta.json`, dotfiles, `root /var/projects/eashesterikova/output;`, страница отказа `/var/www/teachloom/401.html`).
- Дефолтный `default` в `sites-enabled` заменяется заглушкой `return 444;` (неизвестные хосты и прямые обращения по IP сбрасываются).
- Два сертификата через `certbot --nginx`:
  - `eashesterikova-app`: `teachloom.devil-on-the-wheel.ru`, `api.teachloom.devil-on-the-wheel.ru`.
  - `eashesterikova-pres`: `tloom-pres.devil-on-the-wheel.ru`.
- `ufw`: `default deny incoming`, `default allow outgoing`, `allow <SSH_PORT>/tcp`, `allow 80/tcp`, `allow 443/tcp`, затем `ufw --force enable` с проверкой нового SSH-подключения.

## Risks / Trade-offs

- **RAM (1.9 GiB без swap):** для 1 инстанса + PostgreSQL ресурса достаточно; при добавлении 2-го инстанса рекомендуется добавить swap 2 GiB.
- **Пустой `TEACHER_PASSWORD_HASH`:** до установки хеша пользователем через `make be-hash-password` авторизация преподавателя на `eashesterikova` будет отключена. Это явно фиксируется в итоговом отчёте и `.infra/docs/`.
- **Откат миграций БД:** при откате контейнера backend автоматический `alembic downgrade` не выполняется (безопаснее делать обратную миграцию вручную во избежание потери данных).
- **Видимость пакетов GHCR:** для публичного репозитория новые пакеты должны быть доступны на чтение `loomupdate`; если GHCR создаст их приватными, потребуется сделать пакеты публичными или настроить `docker login` с `read:packages`.
