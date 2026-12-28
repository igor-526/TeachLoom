# deploy-cicd Specification

## Purpose

Определяет контракт CI/CD и серверного развёртывания TeachLoom: автоматическую проверку, сборку и публикацию образов в GHCR, безопасный деплой по SSH через встроенный `openssh-client`, мультиинстансное обновление без Docker Compose по манифесту, системный `nginx` с раздельными TLS-сертификатами и изоляцию локальных портов через `ufw`.

## Requirements

### Requirement: Единый CI/CD workflow релиза TeachLoom
Репозиторий SHALL содержать `.github/workflows/deploy-release.yml`, запускаемый по `push` в ветку `release` и через `workflow_dispatch`. Workflow MUST использовать `concurrency` с `cancel-in-progress: false`, `permissions: {}` по умолчанию (чтение содержимого для проверок и сборок, `packages: write` только у сборок) и строгий DAG из 7 jobs: параллельные проверки, затем параллельные сборки в GHCR, затем деплой.

#### Scenario: Падение проверки одного из модулей блокирует сборку
- **WHEN** в `deploy-release.yml` завершается с ошибкой `backend-check`, `frontend-check` или `mcp-check`
- **THEN** задачи `backend-build`, `frontend-build`, `mcp-build` и `deploy` не выполняются

#### Scenario: Падение сборки одного из образов блокирует деплой
- **WHEN** в `deploy-release.yml` завершается с ошибкой `backend-build`, `frontend-build` или `mcp-build`
- **THEN** задача `deploy` по SSH не выполняется

#### Scenario: Сборка и публикация образов в GHCR
- **WHEN** все три проверки успешны
- **THEN** публикуются образы `ghcr.io/igor-526/teachloom-backend`, `ghcr.io/igor-526/teachloom-frontend` и `ghcr.io/igor-526/teachloom-mcp` с тегами `sha-<short>` и `release`, причём образ frontend собирается с `--build-arg NEXT_PUBLIC_API_BASE_URL=auto`

#### Scenario: Проверки сервиса MCP
- **WHEN** выполняется mcp-check
- **THEN** проверяются форматирование и правила Ruff, типы basedpyright и тесты pytest с зависимостями из lock-файла

### Requirement: Безопасное SSH-подключение при деплое
Задача `deploy` MUST использовать встроенный `openssh-client` (без сторонних marketplace actions), загружать параметры подключения (`SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`) из GitHub Repository Secrets и хранить временные ключ и `known_hosts` в `$RUNNER_TEMP` с правами `0600` и удалением в `trap ... EXIT`, применяя `StrictHostKeyChecking=yes`, `IdentitiesOnly=yes` и `BatchMode=yes`.

#### Scenario: Отсутствие обязательного секрета
- **WHEN** один из обязательных секретов `SSH_*` не задан
- **THEN** задача `deploy` завершается с ненулевым кодом ошибки до вызова `ssh`

#### Scenario: Отсутствие утечек в публичном репозитории
- **WHEN** проверяются `.github/workflows/deploy-release.yml` и коммитируемая документация
- **THEN** в них отсутствуют реальный IP-адрес сервера, нестандартный SSH-порт, email, пароли, приватные ключи и значения секретов

### Requirement: Мультиинстансный деплой без Docker Compose на сервере
В `/home/loomupdate/scripts/` SHALL располагаться `deploy.sh`, манифест инстансов `instances.manifest` и каталог `env/` (`<prefix>.deploy.env`, `<prefix>.backend.env`, `<prefix>.frontend.env`, `<prefix>.mcp.env` без кавычек для `docker run --env-file`). Скрипт MUST работать с Docker напрямую под `flock`, выполнять `docker pull` до остановки контейнеров, запускать миграции, проверять доступность сервисов и откатываться на прежний образ при сбое.

#### Scenario: Массовое обновление всех инстансов из манифеста
- **WHEN** вызывается `deploy.sh --all --tag <tag>`
- **THEN** обновляются все инстансы, перечисленные в `instances.manifest` (игнорируя пустые строки и строки, начинающиеся с `#`)

#### Scenario: Ошибка миграции не останавливает работающий сервис
- **WHEN** контейнер `<prefix>-teachloom-migration` завершается с ненулевым кодом ошибки
- **THEN** скрипт завершает обновление инстанса с ошибкой, оставляя запущенный `<prefix>-teachloom-backend` без изменений

#### Scenario: Изоляция портов и схема инстансов
- **WHEN** развёрнут инстанс `eashesterikova`
- **THEN** его порты опубликованы строго на `127.0.0.1` (`5100` DB, `8100` backend, `3100` frontend), а на сервере включён `ufw` с политикой `default deny incoming` и открытыми только SSH-портом, `80/tcp` и `443/tcp`

#### Scenario: Обновление с MCP
- **WHEN** скрипт обновляет экземпляр
- **THEN** все три образа скачиваются с одним тегом до остановки, MCP запускается после готовности backend в сети экземпляра, порт доступен только на loopback, проверяется его `/health`

#### Scenario: Ошибка запуска MCP
- **WHEN** новый MCP не проходит проверку готовности
- **THEN** обновление завершается ошибкой с восстановлением предыдущего комплекта контейнеров, при первом подключении MCP удаляется неработающий контейнер

### Requirement: Системный Nginx и раздельные TLS-сертификаты
На сервере reverse proxy SHALL настраиваться в системном `nginx` (без Docker-контейнера `presentations-nginx`) в виде одного файла конфигурации на инстанс с отдельными `server`-блоками для frontend, `api`-поддомена и домена презентаций (с `auth_request` и автономной страницей `401.html`). Для домена презентаций MUST выпускаться отдельный TLS-сертификат Let's Encrypt, не содержащий доменов приложения и API в SAN.

#### Scenario: Разделение SAN сертификатов инстанса eashesterikova
- **WHEN** проверяются сертификаты инстанса `eashesterikova`
- **THEN** сертификат `eashesterikova-app` покрывает `teachloom.devil-on-the-wheel.ru` и `api.teachloom.devil-on-the-wheel.ru`, а сертификат `eashesterikova-pres` покрывает только `tloom-pres.devil-on-the-wheel.ru`

### Requirement: Кэш проверки доступа, heartbeat и пинг в системном nginx

Инструкция деплоя SHALL описывать для `server`-блока домена презентаций каждого инстанса то же поведение, что и в Docker: каталог `proxy_cache` проверки доступа, кэш `/_auth/verify` до 5 минут, раздачу `/var/www/teachloom/heartbeat.js` по `/_tl/heartbeat.js`, внедрение скрипта через `sub_filter` перед `</html>`, проксирование `/<project>/_tl/ping` на backend инстанса с `limit_req` и резерв `/_tl`. Имена зон MUST быть уникальны для инстанса.

#### Scenario: Несколько инстансов на одном сервере
- **WHEN** на сервере настроены два инстанса по инструкции `docs/instructions/deploy.md`
- **THEN** у каждого свои `keys_zone` кэша и зона `limit_req` с префиксом инстанса, общие `map` объявлены один раз, и `sudo nginx -t` завершается успешно

#### Scenario: Обновление инстанса с новой таблицей сессий
- **WHEN** `deploy.sh` обновляет инстанс до версии с этим изменением
- **THEN** одноразовая миграция создаёт таблицу `access_sessions`, а nginx инстанса после применения конфигурации из инструкции отдаёт `/_tl/heartbeat.js` и проксирует пинг на `127.0.0.1:<BACKEND_PORT>`

### Requirement: Проксирование MCP
Инструкция развёртывания MUST описывать HTTPS через системный nginx для обоих способов подключения к MCP своего экземпляра, передачу Authorization, проверки Host и Origin, отключение кэширования и защиту журналов, включая ошибки.

#### Scenario: Вызов через прокси
- **WHEN** клиент вызывает инструмент с допустимым Host и разрешённым или отсутствующим Origin
- **THEN** запрос поступает на MCP нужного экземпляра без кэширования, токен и полный путь с ним отсутствуют в журналах nginx и сервисов

#### Scenario: Недопустимый источник
- **WHEN** клиент передаёт неизвестный Host или запрещённый Origin
- **THEN** вызов отклоняется до обращения к интеграционному API
