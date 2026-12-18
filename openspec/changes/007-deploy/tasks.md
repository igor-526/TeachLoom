## 1. Frontend: режим `NEXT_PUBLIC_API_BASE_URL=auto`

- [x] 1.1 Обновить `services/frontend/src/lib/config.ts`: поддержать `NEXT_PUBLIC_API_BASE_URL=auto` (вычисление `${protocol}//api.${hostname}` без двойного `api.`, ошибка на SSR/`localhost`/IP/хосте без точки) с сохранением явного URL и ошибки при пустом/отсутствующем значении.
- [x] 1.2 Обновить unit-тесты `services/frontend/src/lib/config.test.ts` (явный URL, `auto` с обычным доменом, `auto`/`AUTO` с `api.`, `localhost`, IPv4, IPv6, хост без точки, отсутствие `window.location`, пустое/отсутствующее значение).
- [x] 1.3 Выполнить проверки frontend (`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`) и пересобрать локальный Docker-контейнер frontend (`make fe-build && make fe`).

## 2. CI/CD workflow и GitHub Secrets

- [x] 2.1 Создать `.github/workflows/deploy-release.yml` (триггеры `push` в `release` и `workflow_dispatch`, `permissions: {}`, `concurrency` без отмены, DAG из 5 jobs: `backend-check` + `frontend-check` → `backend-build` + `frontend-build` в GHCR → `deploy` по SSH).
- [x] 2.2 Сгенерировать отдельную SSH-пару `~/.ssh/gha_loomupdate_ed25519` и добавить публичный ключ в `/home/loomupdate/.ssh/authorized_keys` с ограничениями `no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty`.
- [x] 2.3 Добавить Repository Secrets (`SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`) в `igor-526/TeachLoom`.

## 3. Сервер: скрипт деплоя, манифест, Nginx, HTTPS и `ufw`

- [x] 3.1 Создать `/home/loomupdate/scripts/`, `env/`, `instances.manifest` (с записью `eashesterikova`) и `deploy.sh` (Docker без compose, `flock`, `pull` до остановки, миграция, healthcheck + откат, prune dangling-образов).
- [x] 3.2 Создать `env/eashesterikova.{deploy,backend,frontend}.env` (значения без кавычек, сгенерированный `SECRET_KEY`, пустой `TEACHER_PASSWORD_HASH`, права `0600`).
- [x] 3.3 Настроить системный `nginx`: скопировать `401.html` в `/var/www/teachloom/401.html`, создать `/etc/nginx/sites-available/eashesterikova.conf` (3 `server`-блока), отключить стандартный `default` (заглушка `return 444`), проверить доступ `www-data` к `/var/projects/eashesterikova/output` и `nginx -t`.
- [x] 3.4 Выпустить два отдельных TLS-сертификата через `certbot --nginx` (`eashesterikova-app` и `eashesterikova-pres`) с указанным email пользователя и проверить таймер автопродления.
- [x] 3.5 Настроить и включить `ufw` (`allow <SSH_PORT>/tcp`, `80/tcp`, `443/tcp`, `default deny incoming`, `default allow outgoing`) и проверить новое SSH-подключение.

## 4. Документация и проверки

- [x] 4.1 Создать `docs/instructions/deploy.md`, обновить `docs/instructions/frontend.md`, `README.md` и секцию «Не выпущено» в `docs/CHANGELOG.md` (без IP, нестандартного SSH-порта, email и секретов).
- [x] 4.2 Обновить локальную документацию `.infra/docs/` (фактические параметры БД/портов/скрипта/nginx/сертификатов/ufw/отпечатка `gha_loomupdate_ed25519`, без приватных ключей и паролей).
- [x] 4.3 Проверить сохранность `Makefile`, `services/backend/Makefile`, `.gitignore`, `AGENTS.md`, отсутствие утечек секретов в diff и выполнить backend-проверки (`make lint`, `make test`, `basedpyright`) для подтверждения зелёного baseline.
- [ ] 4.4 Зафиксировать результаты в `docs/briefs/007_deploy.md` и выполнить первый релизный тест на ветке `release` (с проверкой workflow, видимости GHCR, миграции, HTTPS на всех трёх доменах и закрытого порта БД).
