# Design

## Context

Мотивация и состав изменений описаны в `proposal.md`. Ниже — фактическое состояние окружения по итогам read-only инспекции 18.12.2026:

- **Локальный `/srv/TeachLoom`**: ветка `main` (`27524fa6db37af3486609d8a548d0022e14ae4d3`), `git remote` не настроен, каталог `.github/` отсутствует. В `services/backend/.env.example` и `.docker-compose/docker-compose.backend.yml` каталог проектов задаётся через `PROJECTS_PATH` (по умолчанию `/srv/PresentationMaster/output`) и монтируется в `backend-service` только для чтения без секции `environment:`.
- **Локальный `/srv/PresentationMaster`**: `origin = git@github.com:igor-526/PresentationMaster.git`, ветка `main`, `HEAD` `21a0004`, рабочая копия чистая, вложенных `.git` нет, `.github/` отсутствует. Презентации и `meta.json` лежат в подкаталоге `output/`.
- **GitHub (`igor-526/PresentationMaster`)**: репозиторий **публичный** (`visibility: PUBLIC`, `isPrivate: false`), `defaultBranchRef: main`, права `ADMIN`. Секретов: 0, переменных: 0, Environments: 0. Токен `gh` (аккаунт `igor-526`, протокол `ssh`) имеет скоупы `admin:public_key`, `gist`, `read:org`, `repo` (без скоупа `workflow` — для `git push` по SSH это не мешает, но для HTTPS/API с файлами workflow потребовался бы `workflow`).
- **Локальный `~/.ssh/config`**: определены алиасы `github.com` (`User git`), `tloom_teachloom` (`User teachloom`), `tloom_presupdate` (`User presupdate`), `tloom_loomupdate` (`User loomupdate`). Все три `tloom_*` используют общий нестандартный SSH-порт (IP и номер порта не хранятся в коммитируемых файлах и указываются только в `.infra/docs/` и `~/.ssh/config`).
- **Удалённый сервер (hostname `reagshsqby`)**: `Ubuntu 26.04.1 LTS (Resolute Raccoon)`, `git 2.53.0`, `screen`, `docker 29.10.2` (контейнеров нет), 2 vCPU, 1.9 GiB RAM, 28 GiB диск (`/dev/vda1`, свободно 25 GiB). Утилиты `setfacl`/`getfacl` **отсутствуют**. Отпечаток ED25519 host key сервера: `SHA256:QaEHIGYVioUAAtUk1VbOdmPXVIJK1yLEKfVfNDmwqlM`.
- **Пользователи сервера**:
  - `teachloom` (`uid=1001`, группы `teachloom, sudo, users, docker`, `umask 0002`): в `~/.ssh` есть `authorized_keys`, `config` (сейчас права `0664`, нужно исправить на `0600`), `github_ed25519` (`0600`), `github_ed25519.pub` (отпечаток `SHA256:T5sdEEZPZXeG87qRrmla/54LgNogIee6rgq2Ow3HfcQ`, отличается от локального ключа), `known_hosts` с `github.com`. `ssh -T git@github.com` → exit 1 (`Hi igor-526! You've successfully authenticated...`). **Это личный SSH-ключ аккаунта `igor-526`**, а не Deploy Key.
  - `presupdate` (`uid=1002`, группы `presupdate, users`, `umask 0002`): в `~/.ssh` только `authorized_keys` (1 ключ, отпечаток `SHA256:V9sLNsbtS+FOhX2RC7VTlDmjsPUSUScSsq1Njom6xVc`, совпадает с локальным `~/.ssh/tloom_presupdate_ed25519.pub`). `config`, ключа GitHub и `known_hosts` нет; `ssh -T git@github.com` → exit 255 (`Host key verification failed`).
  - `loomupdate` (`uid=1003`, группы `loomupdate, users, docker`, `umask 0002`): в `~/.ssh` только `authorized_keys`; `ssh -T git@github.com` → exit 255.
  - Общая группа `users` (`gid=100`) включает ровно `teachloom, presupdate, loomupdate`.
  - Под `teachloom` существует detached `screen`-сессия `16828.root` от `12/18/26 08:18:58`.
- **Каталоги и git на сервере**:
  - `/var/projects`: `0755`, `teachloom:root`.
  - `/var/projects/eashesterikova`: `0775`, `teachloom:teachloom`, чистый клон `git@github.com:igor-526/PresentationMaster.git` (`main`, `21a0004`). `pull.rebase` и `core.sharedRepository` не заданы. `/etc/gitconfig` и `~/.gitconfig` у всех трёх пользователей отсутствуют.
  - `presupdate` и `loomupdate` могут читать `/var/projects/eashesterikova`, но не могут писать (`NOT_WRITABLE`), а `git status` завершается с exit 128 (`fatal: detected dubious ownership`).
  - Сервисов/контейнеров, читающих `/var/projects`, на сервере сейчас нет.

## Goals / Non-Goals

**Goals:**
- Задокументировать сервер в gitignored `/srv/TeachLoom/.infra/docs/` без попадания IP/портов и секретов в коммитируемые файлы.
- Обеспечить безопасный, повторяемый и неинтерактивный `git pull --rebase origin main` на сервере от `presupdate` по `push` в `main` репозитория `igor-526/PresentationMaster`.
- Обеспечить корректный совместный доступ (`teachloom`, `presupdate`, `loomupdate`) к `/var/projects/eashesterikova` и задел для будущих `/var/projects/<user>`.
- Подготовить прозрачную таблицу GitHub Secrets и точный перечень шагов, требующих root-доступа.
- Спланировать безопасную end-to-end проверку через тестовый `index.html` в `output/` и откат отдельным коммитом.

**Non-Goals:**
- Реализация изменений, правки на сервере, создание workflow или установка секретов на этапе планирования.
- Деплой самого приложения TeachLoom (`loomupdate` workflow) или настройка Nginx/Caddy/Docker на сервере.
- Изменение кода `services/backend`, `services/frontend`, `Makefile`, `services/backend/Makefile` или незакоммиченных файлов задачи `002_projects_read`.
- Создание `sync` main specs, архивация, коммиты или теги в `/srv/TeachLoom`.

## Decisions

### 1. Локальная документация `.infra/docs` и `.gitignore`

- **Решение**: добавить правило `.infra/` в `/srv/TeachLoom/.gitignore` и создать в `/srv/TeachLoom/.infra/docs/` три файла:
  1. `server.md` — паспорт машины (IP/host, порт SSH, ОС, ресурсы, алиасы `~/.ssh/config`, отпечатки SSH host keys).
  2. `users-and-access.md` — пользователи, UID/GID, группы, схема прав `/var/projects`, отпечатки публичных ключей, алгоритм root-доступа (`screen` `root` под `teachloom` → `sudo su`).
  3. `projects-cicd.md` — установки (`/var/projects/eashesterikova`), связь с `PROJECTS_PATH`, перечень имён GitHub Secrets (без значений), команды диагностики и ручного отката.
- **Альтернатива**: хранить документацию в `docs/infra/` в git с замаскированными IP. Отклонено: противоречит задаче и неудобно для эксплуатации (в `.infra/docs` можно хранить реальные IP/порт, сохраняя запрет на приватные ключи, токены и пароли).
- **Проверка**: `git check-ignore -v .infra/docs/server.md` должен указывать на `.gitignore`, а `git status` — не показывать `.infra/`.

### 2. Разделение SSH-ключей и доступ к GitHub на сервере

Критически важно разделять два независимых ключа:
- **(а) Outbound-ключ (сервер → GitHub)**: используется `git pull origin main` на сервере.
- **(б) Inbound-ключ (GitHub Actions → сервер)**: используется workflow для входа по SSH на сервер под `presupdate`. Это **обязательно отдельная** новая пара `ed25519` (без passphrase), не совпадающая ни с `github_ed25519`, ни с локальным `~/.ssh/tloom_presupdate_ed25519`.

По ключу GitHub на сервере (а):
- **Базовый вариант (строго по тексту задачи)**: скопировать `github_ed25519` (`0600`), `github_ed25519.pub` (`0644`), `config` (**исправив права на `0600` у всех, включая `teachloom`, где сейчас `0664`**) и записи `github.com` в `known_hosts` (`0600` или `0644`, с проверкой отпечатка) из `/home/teachloom/.ssh` в `/home/presupdate/.ssh` и `/home/loomupdate/.ssh`, выставить `chown <user>:<user>`.
- **Рекомендуемая безопасная альтернатива (вынесена на подтверждение)**: поскольку `github_ed25519` у `teachloom` — **личный ключ аккаунта `igor-526` с правами записи во все репозитории**, безопаснее вместо его копирования создать отдельные **read-only Deploy Keys** (`ed25519`):
  - для `presupdate` — в репозитории `igor-526/PresentationMaster` (только чтение);
  - для `loomupdate` — в репозитории `TeachLoom` (только чтение, когда появится remote).
  (При этом для генерации Deploy Keys внутри `presupdate`/`loomupdate` root-доступ не требуется.)

### 3. Права доступа к `/var/projects` и `/var/projects/eashesterikova`

- **Решение**: использовать POSIX-группу + `setgid` + `git core.sharedRepository=group` (без установки пакета `acl`, так как `setfacl`/`getfacl` сейчас отсутствуют).
  - Рекомендуется создать выделенную группу `projects` (`groupadd projects`) и включить в неё `teachloom`, `presupdate`, `loomupdate` (`usermod -aG projects ...`).
  - Альтернатива: использовать уже существующую группу `users` (`gid=100`, сейчас содержит ровно этих трёх пользователей) — не требует создания группы, но хуже изолирует каталог, если в будущем на сервере появятся другие пользователи.
  - На `/var/projects`: `chgrp projects /var/projects && chmod 2775 /var/projects` (чтобы новые `/var/projects/<user>` автоматически наследовали группу `projects`).
  - На `/var/projects/eashesterikova`:
    - `chgrp -R projects /var/projects/eashesterikova`
    - `find /var/projects/eashesterikova -type d -exec chmod 2775 {} +`
    - `find /var/projects/eashesterikova -type f -exec chmod g+rw {} +` — **именно `g+rw`, а не `0664`**, чтобы сохранить существующие биты исполнения `x` (в `PresentationMaster` файлы `.md` имеют `rwxrwxr-x`) и не вызвать ложный diff по `core.filemode`.
  - Сохранять `o+rX`, чтобы `backend-service` в Docker мог читать `/var/projects/<user>/output` через read-only bind mount под своим UID.
  - В репозитории: `git -C /var/projects/eashesterikova config core.sharedRepository group`.
  - Примечание: `umask` у всех трёх пользователей уже `0002`, что согласуется с `g+rw`.

### 4. Политика `git`: `rebase` и `safe.directory`

- **Решение**:
  - Локально в `/var/projects/eashesterikova/.git/config`: `pull.rebase true` и `core.sharedRepository group`.
  - Системно в `/etc/gitconfig` (под root): `pull.rebase true` и точечно `safe.directory = /var/projects/eashesterikova` (при добавлении новых установок добавлять конкретный путь `/var/projects/<user>`).
  - В качестве альтернативы системному `/etc/gitconfig` (если не нужен root для git-конфига) — прописать `git config --global pull.rebase true` и `git config --global --add safe.directory /var/projects/eashesterikova` под каждым из трёх пользователей.
  - **Запрещено** использовать `safe.directory = *` (ослабляет защиту от подмены `.git`).
  - В workflow запускать `git pull --rebase origin main` **без** `--autostash` и предварительно проверять чистоту `git status --porcelain`: при грязной рабочей копии падать с явной ошибкой, не пряча и не теряя локальные изменения.

### 5. GitHub Actions workflow (`igor-526/PresentationMaster`)

- **Файл**: `/srv/PresentationMaster/.github/workflows/deploy-projects.yml`.
- **Выбор инструмента SSH**: встроенный в `ubuntu-latest` **`openssh-client`** (временный приватный ключ в `$RUNNER_TEMP/deploy_key` с `chmod 600` и гарантированным удалением через `trap 'rm -f ...' EXIT`, `known_hosts` в `$RUNNER_TEMP/known_hosts`, флаги `-o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$RUNNER_TEMP/known_hosts" -o IdentitiesOnly=yes -o ConnectTimeout=15 -o ServerAliveInterval=15 -o ServerAliveCountMax=3`).
  - Альтернативы: `appleboy/ssh-action` (Docker-action, лишняя внешняя зависимость) или `webfactory/ssh-agent` (удобно, но требует доверия стороннему action и пининга по SHA). Чистый `openssh-client` минимален, прозрачен и не зависит от marketplace.
- **Ключевые параметры workflow**:
  - `on`: `push` в `branches: [main]` + (опционально, рекомендуется) `workflow_dispatch` для ручного перезапуска.
  - `permissions: {}` (минимальные привилегии; `actions/checkout` не нужен).
  - `concurrency`: `group: deploy-projects-main`, `cancel-in-progress: false` (защита от обрыва `git pull --rebase` и зависшего `.git/index.lock`).
  - `timeout-minutes: 5`.
  - Без флага `-v` у `ssh` и без вывода значений секретов/переменных (репозиторий **публичный**!).
  - Все значения (`SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`, `DEPLOY_PATH`) передаются через `env:` / `secrets.*`, а `DEPLOY_PATH` передаётся в удалённую оболочку позиционным аргументом `bash -s -- "$DEPLOY_PATH"` без подстановки в текст команды.
- **Команда на сервере (от `presupdate`, без root)**:
  1. Проверка наличия каталога `DEPLOY_PATH` и `.git`.
  2. Проверка чистоты `git status --porcelain` (если не пусто — `exit 1`).
  3. `git pull --rebase origin main`.
  4. Вывод короткого хеша `git rev-parse --short HEAD`.
- **Масштабирование на будущие установки**:
  - Если у каждого преподавателя отдельный репозиторий — использовать этот же шаблон workflow (или reusable workflow) со своими секретами.
  - Если один репозиторий на несколько установок — перейти на `strategy.matrix` по списку `environment` / `deploy_path` (с индивидуальным `DEPLOY_PATH` на каждый target).

### 6. Проектирование GitHub Secrets

Все секреты создаются в репозитории **`igor-526/PresentationMaster`** → *Settings → Secrets and variables → Actions → Repository secrets* (Environment сейчас не требуется; можно ввести при появлении нескольких установок).

| Имя секрета | Тип | Назначение | Формат / пример (без реальных значений) | Кто и как получает | Нужна ли запись на сервер |
|---|---|---|---|---|---|
| `SSH_HOST` | Secret | IP-адрес или домен сервера | `<IPv4 или FQDN>` | Пользователь: `HostName` из `~/.ssh/config` для `tloom_presupdate` | Нет |
| `SSH_PORT` | Secret | SSH-порт сервера | `<число, 1–65535>` | Пользователь: `Port` из `~/.ssh/config` для `tloom_presupdate` | Нет |
| `SSH_USER` | Secret | UNIX-пользователь деплоя | `presupdate` | Пользователь (фиксированное значение) | Нет |
| `SSH_PRIVATE_KEY` | Secret | Приватный ключ для входа GitHub Actions на сервер | Полный текст `-----BEGIN OPENSSH PRIVATE KEY----- ...` (с переводом строки в конце) | Пользователь: **новая** пара `ed25519` без passphrase (`ssh-keygen`) | **Да**: добавить `.pub` в `/home/presupdate/.ssh/authorized_keys` (не затирая существующий ключ!) |
| `SSH_KNOWN_HOSTS` | Secret | Публичный ключ хоста сервера для строгой проверки | `[<HOST>]:<PORT> ssh-ed25519 AAAA...` | Пользователь: `ssh-keyscan -p <PORT> -t ed25519 <HOST>` + сверка отпечатка | Нет |
| `DEPLOY_PATH` | Secret | Абсолютный путь к клону на сервере | `/var/projects/eashesterikova` | Пользователь (фиксированное значение; в Secret, чтобы не светить имя/путь в публичном репо) | Нет |

**Почему `SSH_PORT`, `SSH_USER` и `DEPLOY_PATH` в Secrets, а не в Variables:** репозиторий `igor-526/PresentationMaster` — публичный. Хранение их в Secrets исключает показ нестандартного порта, системного имени пользователя и пути с именем преподавателя в файле workflow и публичных логах (GitHub Actions маскирует значения Secrets).

**Инструкция для пользователя (выполнить ДО запуска реализации):**
1. Сгенерировать отдельную SSH-пару `ed25519` без passphrase:
   `ssh-keygen -t ed25519 -a 100 -N "" -C "github-actions-presupdate" -f ~/.ssh/gha_presupdate_ed25519`
2. Добавить публичную часть `~/.ssh/gha_presupdate_ed25519.pub` **второй строкой** в `/home/presupdate/.ssh/authorized_keys` на сервере (например, `ssh-copy-id -i ~/.ssh/gha_presupdate_ed25519.pub tloom_presupdate`). Рекомендуется дописать в начало строки `authorized_keys` ограничения: `no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty`. Существующий ключ `tloom_presupdate` (`SHA256:V9sLNsbtS+FOhX2RC7VTlDmjsPUSUScSsq1Njom6xVc`) не удалять.
3. Получить `SSH_KNOWN_HOSTS`, подставив `HOST` и `PORT` из `~/.ssh/config` для `tloom_presupdate`:
   `ssh-keyscan -p <PORT> -t ed25519 <HOST> 2>/dev/null | tee /tmp/tloom_kh && ssh-keygen -lf /tmp/tloom_kh`
   Убедиться, что отпечаток совпадает с `SHA256:QaEHIGYVioUAAtUk1VbOdmPXVIJK1yLEKfVfNDmwqlM` (затем удалить `/tmp/tloom_kh`).
4. Добавить 6 указанных секретов в `igor-526/PresentationMaster` (через GitHub UI или `gh secret set -R igor-526/PresentationMaster <NAME>`).
5. Подтвердить ответы на открытые вопросы (см. `Open Questions`) и проверить, что под `teachloom` открыта `screen`-сессия `root` с активированным `sudo su`.

### 7. Соотношение `output/` и корня репозитория

`/var/projects/eashesterikova` является клоном всего репозитория `PresentationMaster`, а сами презентации и `meta.json` находятся в `/var/projects/eashesterikova/output/`.
- Workflow всегда выполняет `git pull` в корне `/var/projects/eashesterikova`.
- При будущем запуске TeachLoom backend на сервере в `services/backend/.env` нужно указывать `PROJECTS_PATH=/var/projects/eashesterikova/output` (зафиксировать в `.infra/docs/projects-cicd.md`).
- Тестовую папку для проверки CI создавать внутри `output/` (без `meta.json`, чтобы backend её игнорировал).

### 8. Шаги, требующие root-доступа

По алгоритму из задачи пользователь открывает `screen`-сессию с именем `root` под пользователем `teachloom` и активирует в ней `sudo su`. (Несмотря на то, что на 18.12.2026 сессия `16828.root` уже существует в состоянии `Detached`, `backend` обязан перед подключением запросить подтверждение у пользователя.)

Список root-шагов:
1. Копирование `github_ed25519`, `github_ed25519.pub`, `config` и `known_hosts` из `/home/teachloom/.ssh` в `/home/presupdate/.ssh` и `/home/loomupdate/.ssh` + `chown` / `chmod` *(не требуется, если выбран вариант с отдельными Deploy Keys)*.
2. Создание группы `projects` (`groupadd projects`) и добавление `teachloom`, `presupdate`, `loomupdate` (`usermod -aG projects ...`) *(не требуется, если выбрана существующая группа `users`)*.
3. Смена группы и `setgid` на `/var/projects` (сейчас `teachloom:root`) и `/var/projects/eashesterikova` (`chgrp -R`, `chmod 2775` на каталоги, `chmod g+rw` на файлы).
4. Настройка системного `/etc/gitconfig` (`pull.rebase = true`, `safe.directory = /var/projects/eashesterikova`) *(опционально: можно заменить на `git config --global` у каждого пользователя без root)*.

## Risks / Trade-offs

- **[Копирование личного ключа `igor-526` в CI-аккаунты]** → Ключ `github_ed25519` у `teachloom` даёт write-доступ ко всем репозиториям `igor-526`. Компрометация `presupdate` или `loomupdate` поставит под угрозу все репозитории. *Mitigation*: явно предложить пользователю замену на отдельные read-only Deploy Keys (вариант Б); при выборе копирования — жёстко ограничить права `0600` и задокументировать риск в `.infra/docs/users-and-access.md`.
- **[Публичность репозитория `igor-526/PresentationMaster`]** → Файл workflow и логи запусков видны всем в интернете. *Mitigation*: убрать `SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`, `DEPLOY_PATH` в Secrets; не включать `ssh -v`; проверить логи первого прогона через `gh run view --log`.
- **[Нестандартный порт и случайная утечка в коммит]** → *Mitigation*: не хранить IP и порт в коммитируемых файлах TeachLoom/OpenSpec/brief/CHANGELOG; использовать только SSH-алиасы; перед завершением проверить diff через `rg`.
- **[Случайная перезапись `authorized_keys` у `presupdate`]** → Потеря доступа по `tloom_presupdate`. *Mitigation*: добавлять новый ключ GitHub Actions только append-ом (`>>` или `ssh-copy-id`), предварительно проверив `wc -l`.
- **[Ложный diff `filemode` при `chmod -R`]** → В `PresentationMaster` файлы `.md` имеют бит `x`. *Mitigation*: применять `chmod g+rw` вместо числового `0664` к файлам и проверять `git status` сразу после.
- **[Права `0664` на `~/.ssh/config` у `teachloom`]** → При копировании с сохранением прав OpenSSH может отклонить `config`. *Mitigation*: явно выставить `chmod 0600 ~/.ssh/config` у `teachloom`, `presupdate` и `loomupdate`.
- **[Локальные правки или конфликты на сервере]** → `git pull --rebase` завершится ошибкой. *Mitigation*: явная проверка `git status --porcelain` до pull и немедленный выход с понятным сообщением; диагностика через `gh run view --log` и ручное разрешение под `teachloom`.
- **[Отсутствие `workflow` скоупа в токене `gh`]** → Не мешает `git push` по SSH (репозиторий `PresentationMaster` настроен на SSH), но при использовании HTTPS push будет отклонён. *Mitigation*: пушить только по SSH.
- **[История `main` после тестового коммита]** → В публичной истории `main` останутся 2 коммита (добавление и откат тестового `index.html`). *Mitigation*: это прямое требование задачи; использовать понятные commit messages и минимальный `output/test_ci_sync/index.html` без `meta.json`.

## Migration Plan

Реализация выполняется **только после** установки GitHub Secrets пользователем, ответов на открытые вопросы и команды на старт:

1. **Локально в `/srv/TeachLoom`** (без root):
   - Добавить `.infra/` в `.gitignore`, проверить `git check-ignore`.
   - Создать `.infra/docs/{server.md,users-and-access.md,projects-cicd.md}` (без приватных ключей/токенов).
2. **Проверка предусловий** (без root):
   - Убедиться через `gh secret list -R igor-526/PresentationMaster`, что 6 секретов установлены (проверяются только имена).
   - Убедиться, что в `/home/presupdate/.ssh/authorized_keys` 2 ключа (старый + новый GitHub Actions).
   - Убедиться, что `git -C /srv/PresentationMaster status` чист и `git -C /var/projects/eashesterikova status` чист.
3. **Настройка сервера — root-шаги** (после подтверждения пользователя, через `screen` `root` под `teachloom`):
   - Исправить `chmod 0600 /home/teachloom/.ssh/config`.
   - Настроить SSH к GitHub для `presupdate` и `loomupdate` (копирование ключа + `config` + `known_hosts` с `0600` и `chown`, либо альтернативно — Deploy Keys без root).
   - Создать группу `projects` и добавить `teachloom`, `presupdate`, `loomupdate` (или использовать `users` по решению пользователя).
   - Выставить группу и `setgid` на `/var/projects` (`2775`) и `/var/projects/eashesterikova` (`2775` на каталоги, `g+rw` на файлы).
   - Настроить `/etc/gitconfig`: `pull.rebase = true` и `safe.directory = /var/projects/eashesterikova`.
4. **Настройка репозитория и проверка на сервере** (без root):
   - Под `teachloom`: `git -C /var/projects/eashesterikova config pull.rebase true` и `git config core.sharedRepository group`.
   - Под всеми тремя пользователями (`tloom_teachloom`, `tloom_presupdate`, `tloom_loomupdate`): проверить `ssh -T -o BatchMode=yes git@github.com`, `git -C /var/projects/eashesterikova status` (exit 0, чисто), `git config --get pull.rebase` (`true`), `id` (наличие общей группы).
5. **Добавление workflow в `/srv/PresentationMaster`**:
   - Создать `.github/workflows/deploy-projects.yml`.
   - Закоммитить и запушить в `main` по SSH.
   - Проверить запуск workflow через `gh run list` / `gh run watch` / `gh run view --log` (успех, нет утечек секретов).
6. **End-to-end тестирование и откат**:
   - Создать `/srv/PresentationMaster/output/test_ci_sync/index.html` (без `meta.json`), закоммитить и запушить в `main`.
   - Дождаться `success` workflow через `gh run watch`.
   - Проверить на сервере: файл существует, `HEAD` совпадает, группа/права корректны (`2775`/`g+rw`), `git status` чист.
   - Откатить отдельным коммитом (`git revert --no-edit <sha>` или `git rm -r output/test_ci_sync && git commit`), запушить в `main`.
   - Дождаться `success` workflow через `gh run watch`.
   - Проверить на сервере: каталог `output/test_ci_sync` удалён, `HEAD` совпадает, `git status` чист от всех трёх пользователей.
7. **Документация и финальная проверка `/srv/TeachLoom`**:
   - Обновить `docs/CHANGELOG.md` (только под `## Не выпущено`, без смены версии/коммита/тега). При необходимости кратко упомянуть `.infra/docs` в `README.md` (без IP/портов).
   - Проверить `git status` и `sha256sum` защищённых файлов (файлы `002_projects_read`, оба `Makefile`, `AGENTS.md`, `openspec/config.yaml` не тронуты).
8. **Стратегия отката при сбое**:
   - Workflow: удалить `.github/workflows/deploy-projects.yml` отдельным коммитом в `PresentationMaster`.
   - Сервер: откатить права (`chgrp -R teachloom /var/projects/eashesterikova`), убрать `/etc/gitconfig` и созданные файлы в `~/.ssh` `presupdate`/`loomupdate` (не трогая `authorized_keys`).

## Open Questions

Перед началом реализации пользователю нужно подтвердить (при отсутствии возражений используются значения в скобках):

1. **SSH-ключ GitHub на сервере**: копировать личный ключ `github_ed25519` (`igor-526`, write ко всем репо) строго по тексту задачи, или заменить на отдельные **read-only Deploy Keys** для `presupdate` (и позже `loomupdate`)? *(Рекомендуется: Deploy Keys; базовый вариант по тексту задачи: копирование.)*
2. **Группа доступа**: использовать существующую группу `users` или создать выделенную группу `projects`? *(Рекомендуется: `projects`.)*
3. **Секреты в публичном репо**: подтвердить хранение `SSH_HOST`, `SSH_PORT`, `SSH_USER`, `DEPLOY_PATH` в GitHub Secrets (не в Variables и не в YAML), чтобы не светить нестандартный порт и путь в публичном `igor-526/PresentationMaster`. *(Рекомендуется: да.)*
4. **Дополнительные параметры workflow**: добавлять ли триггер `workflow_dispatch` (для ручного перезапуска) и падать ли при грязной рабочей копии на сервере без `--autostash`? *(Рекомендуется: да.)*
5. **Пуш в `PresentationMaster`**: подтвердить разрешение `backend` делать коммиты и `git push origin main` в `/srv/PresentationMaster` (добавление workflow + тестовый коммит `index.html` + коммит отката; оба тестовых коммита останутся в публичной истории `main`). *(Рекомендуется: да.)*
6. **Root-сессия**: подтвердить актуальность существующей `screen`-сессии `16828.root` под `teachloom` (что внутри активирован `sudo su`) перед запуском root-шагов.
7. **Масштабирование (на будущее, не блокирует текущую задачу)**: планируется ли один репозиторий на несколько преподавателей или отдельный репозиторий на каждого преподавателя?
