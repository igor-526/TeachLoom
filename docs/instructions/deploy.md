# Деплой и CI/CD TeachLoom

Промышленное развёртывание выполняется автоматически через GitHub Actions (`.github/workflows/deploy-release.yml`) и серверный скрипт обновления `/home/loomupdate/scripts/deploy.sh` (хранится только на сервере, в репозиторий не коммитится).

> Фактические адреса, нестандартный SSH-порт, отпечатки ключей и параметры конкретных установок хранятся локально в gitignored-каталоге `.infra/docs/`.

## CI/CD workflow (`.github/workflows/deploy-release.yml`)

- **Триггеры:** `push` в ветку `release` и ручной запуск `workflow_dispatch` (с опциональными параметрами `instance` и `tag`).
- **Concurrency:** `group: deploy-release`, `cancel-in-progress: false` (последовательное выполнение без отмены активного деплоя).
- **Права:** `permissions: {}` на уровне workflow; `contents: read` у проверок, `contents: read` + `packages: write` только у задач сборки образов.
- **Граф зависимостей:**
  ```text
  backend-check  ──┐              ┌── backend-build  ──┐
                   ├── needs ─────┤                    ├── needs ──► deploy (SSH)
  frontend-check ──┘              └── frontend-build ──┘
  ```
  - `backend-check`: `uv sync --locked`, `ruff check .`, `ruff format --check .`, `mypy src tests`, `flake8 src tests`, `basedpyright`, `pytest -m "not infrastructure"`.
  - `frontend-check`: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.
  - `backend-build` / `frontend-build`: публикация в GHCR (`ghcr.io/<owner>/teachloom-backend`, `ghcr.io/<owner>/teachloom-frontend`) с тегами `sha-<short>` и `release` и меткой `org.opencontainers.image.source`. Образ frontend собирается с `--build-arg NEXT_PUBLIC_API_BASE_URL=auto`.
  - `deploy`: подключение по SSH через встроенный `openssh-client` (временные ключ и `known_hosts` в `$RUNNER_TEMP` с правами `0600` и удалением в `trap ... EXIT`, `StrictHostKeyChecking=yes`, `IdentitiesOnly=yes`, `BatchMode=yes`).

### GitHub Repository Secrets

| Секрет | Назначение |
|---|---|
| `SSH_HOST` | Адрес сервера |
| `SSH_PORT` | Порт SSH |
| `SSH_USER` | Пользователь деплоя (`loomupdate`) |
| `SSH_PRIVATE_KEY` | Отдельный приватный ключ `ed25519` для GitHub Actions |
| `SSH_KNOWN_HOSTS` | Публичный `ed25519` host key сервера |

## Серверная схема и мультиинстансность

Каждый инстанс имеет префикс `<prefix>`, собственную Docker-сеть `<prefix>_teachloom_network` и локальные порты строго на `127.0.0.1` с шагом `+100` (начиная с `5100` БД, `8100` backend, `3100` frontend).

Имена контейнеров:
- `<prefix>-teachloom-db` — PostgreSQL 17 (управляется `teachloom` в `~/infrastructure/docker-compose.yml`).
- `<prefix>-teachloom-backend`, `<prefix>-teachloom-migration`, `<prefix>-teachloom-frontend` — управляются `loomupdate` напрямую через `docker run` без `docker compose`.

### Каталог `/home/loomupdate/scripts/`

- `deploy.sh` (`0750`) — скрипт обновления (`--all` или `--instance <prefix>`, опционально `--tag <tag>`). Использует `flock`, скачивает оба образа до остановки работающих контейнеров, запускает одноразовую миграцию `alembic -c alembic.ini upgrade head` (при `SKIP_MIGRATIONS=true` пропускает), проверяет `/health` backend и доступность frontend и откатывает контейнер на предыдущий `Image` ID при ошибке. После успешного обновления всех инстансов очищает dangling-образы.
- `instances.manifest` (`0640`) — список префиксов инстансов для `--all` (один префикс на строку, пустые строки и `#`-комментарии игнорируются).
- `env/` (`0700`):
  - `<prefix>.deploy.env` (`0600`) — параметры инстанса (`PREFIX`, `DOCKER_NETWORK`, `BACKEND_IMAGE`, `FRONTEND_IMAGE`, `BACKEND_PORT`, `FRONTEND_PORT`, `PROJECTS_PATH`, `BACKEND_ENV_FILE`, `FRONTEND_ENV_FILE`).
  - `<prefix>.backend.env` (`0600`) — переменные окружения backend. **Важно:** `docker run --env-file` не снимает кавычки и не интерполирует `$`, поэтому значения (включая `TEACHER_PASSWORD_HASH`) записываются **без кавычек**. Переменную `CORS_ORIGINS` (тип `list[str]`) задавайте как JSON-массив, например `CORS_ORIGINS=["https://example.com"]`, поскольку `pydantic-settings` декодирует `list[str]` из окружения как JSON до `field_validator`.
  - `<prefix>.frontend.env` (`0600`) — `PORT=3400`, `HOSTNAME=0.0.0.0`.

## Системный Nginx, HTTPS и безопасность

- Reverse proxy настроен в системном `nginx` (без Docker-контейнера `presentations-nginx`): один файл `/etc/nginx/sites-available/<prefix>.conf` на инстанс с тремя `server`-блоками (frontend, `api.<домен>`, домен презентаций с `auth_request` и автономной страницей `/var/www/teachloom/401.html`).
- CORS-заголовки выставляет FastAPI (`CORS_ORIGINS`), `nginx` их не дублирует.
- Для каждого инстанса выпускаются два отдельных TLS-сертификата Let's Encrypt через `certbot --nginx`:
  - `<prefix>-app` — домены приложения и `api.<домен>`;
  - `<prefix>-pres` — отдельно домен презентаций (чтобы домены преподавателя не попадали в SAN).
- Все порты Docker публикуются только на `127.0.0.1` (так как Docker обходит `ufw`), а на хосте включён `ufw` с политикой `default deny incoming` и разрешёнными только SSH-портом, `80/tcp` и `443/tcp`.
