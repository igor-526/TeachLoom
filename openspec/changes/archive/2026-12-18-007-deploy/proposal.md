## Why

Приложение TeachLoom готово к первому промышленному развёртыванию (`0.1.0`), включая каталог презентаций, парольную авторизацию преподавателя и разграничение доступа к презентациям. Сейчас в репозитории нет CI/CD-пайплайна сборки и доставки образов, клиентский бандл frontend требует жёстко заданного URL API на этапе сборки (что мешает переиспользовать один образ для нескольких инстансов), а на сервере не настроены скрипт обновления, системный reverse proxy с HTTPS, межсетевой экран `ufw` и выделенный ключ деплоя GitHub Actions.

## What Changes

- **Frontend (`services/frontend/src/lib/config.ts`):** добавляется режим `NEXT_PUBLIC_API_BASE_URL=auto`, при котором в браузере базовый URL backend вычисляется автоматически как `${protocol}//api.${hostname}` (без дублирования `api.`), с явной ошибкой при запуске вне браузера (SSR), на `localhost` или IP-адресе. Явный URL и ошибка при пустом/отсутствующем значении сохраняются без изменений.
- **CI/CD (`.github/workflows/deploy-release.yml`):** единый workflow на `push` в ветку `release` и ручной `workflow_dispatch` (с опциональными `instance` и `tag`). DAG из 5 jobs: параллельные `backend-check` и `frontend-check` → (только при успехе обеих) параллельные `backend-build` и `frontend-build` с публикацией в GHCR (`ghcr.io/igor-526/teachloom-backend`, `ghcr.io/igor-526/teachloom-frontend`, для frontend `--build-arg NEXT_PUBLIC_API_BASE_URL=auto`) → (только при успехе обеих) `deploy` по SSH под `loomupdate` через встроенный `openssh-client` и Repository Secrets.
- **Серверная инфраструктура деплоя (только на сервере, без коммита скрипта в репозиторий):**
  - В `/home/loomupdate/scripts/` создаются `deploy.sh` (управление Docker напрямую без `docker compose`), отдельный манифест инстансов `instances.manifest` и каталог `env/` (`<prefix>.deploy.env`, `<prefix>.backend.env`, `<prefix>.frontend.env`).
  - Поддерживается мультиинстансность с префиксом `<prefix>` и шагом локальных портов `+100` (первый инстанс `eashesterikova`: DB `127.0.0.1:5100`, backend `127.0.0.1:8100`, frontend `127.0.0.1:3100`).
  - Системный `nginx` (без Docker-контейнера `presentations-nginx`): один файл конфигурации на инстанс (`/etc/nginx/sites-available/eashesterikova.conf`) с тремя `server`-блоками (`teachloom.devil-on-the-wheel.ru`, `api.teachloom.devil-on-the-wheel.ru`, `tloom-pres.devil-on-the-wheel.ru`) и два отдельных сертификата Let's Encrypt через `certbot --nginx`.
  - Включается `ufw` (разрешены SSH-порт, `80/tcp`, `443/tcp`; все остальные входящие запрещены), при этом все опубликованные Docker-порты БД и сервисов привязаны строго к `127.0.0.1`.
  - Генерируется отдельная пара SSH-ключей `gha_loomupdate_ed25519` для GitHub Actions с ограничениями в `authorized_keys` и настраиваются Repository Secrets в `igor-526/TeachLoom`.
- **Документация:** добавляется `docs/instructions/deploy.md`, обновляются `docs/instructions/frontend.md`, `README.md` и секция «Не выпущено» в `docs/CHANGELOG.md` (без секретов, IP и нестандартного SSH-порта); фактические параметры сервера и отпечатки ключей фиксируются в gitignored `.infra/docs/`.

## Capabilities

### New Capabilities
- `deploy-cicd`: автоматическая проверка, сборка образов в GHCR и доставка обновлений TeachLoom по SSH на сервер без Docker Compose с поддержкой нескольких инстансов через манифест, системным `nginx`/HTTPS и изоляцией портов.

### Modified Capabilities
- `frontend-shell`: расширение требования конфигурации `NEXT_PUBLIC_API_BASE_URL` поддержкой значения `auto` для вычисления `api.<домен>` в браузере.

## Impact

- Код: `services/frontend/src/lib/config.ts`, `services/frontend/src/lib/config.test.ts` (код `services/backend` не изменяется).
- CI/CD: `.github/workflows/deploy-release.yml`, Repository Secrets `igor-526/TeachLoom`.
- Документация: `docs/instructions/deploy.md`, `docs/instructions/frontend.md`, `README.md`, `docs/CHANGELOG.md`, `.infra/docs/**`.
- Инфраструктура: сервер (`tloom_teachloom`, `tloom_loomupdate`), системный `nginx`, `certbot`, `ufw`, `/home/loomupdate/scripts/`, `/home/teachloom/infrastructure/`.
- Вне scope: изменение `Makefile` / `services/backend/Makefile`, bump версии / release tag, архивация change, создание swap-файла (рекомендовано при добавлении 2-го инстанса).
