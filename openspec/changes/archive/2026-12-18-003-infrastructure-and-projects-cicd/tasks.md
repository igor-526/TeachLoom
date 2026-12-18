# Tasks

> **Важно:** реализация начинается **только после** установки GitHub Secrets пользователем, подтверждения открытых вопросов из `design.md` и явной команды на старт. Все шаги с пометкой `[ROOT]` выполняются через `screen`-сессию `root` под `teachloom` (с активированным `sudo su`) после подтверждения пользователя.

## 1. Проверка предусловий и локальная документация

- [x] 1.1 Проверить предусловия: через `gh secret list -R igor-526/PresentationMaster` подтвердить наличие 6 секретов (`SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`, `DEPLOY_PATH`, без вывода значений); проверить на `tloom_presupdate`, что в `~/.ssh/authorized_keys` присутствуют 2 ключа (старый и новый GitHub Actions); проверить чистоту `git -C /srv/PresentationMaster status` и `git -C /var/projects/eashesterikova status` (exit 0).
- [x] 1.2 Добавить правило `.infra/` в `/srv/TeachLoom/.gitignore` и проверить игнорирование командой `git check-ignore -v .infra/docs/server.md` (должна указывать на `.gitignore`).
- [x] 1.3 Создать каталог `/srv/TeachLoom/.infra/docs/` и заполнить `server.md`, `users-and-access.md`, `projects-cicd.md` по структуре из `design.md` (без приватных ключей, токенов и паролей); проверить, что `git status` в `/srv/TeachLoom` не отображает файлы внутри `.infra/`.

## 2. Настройка SSH-доступа и прав на сервере

- [x] 2.1 `[ROOT]` Исправить права `/home/teachloom/.ssh/config` с `0664` на `0600` и настроить неинтерактивный доступ к `github.com` для `presupdate` и `loomupdate` (по подтверждённому решению из `design.md`: копирование `github_ed25519`, `github_ed25519.pub`, `config` (`0600`) и `known_hosts` с `chown <user>:<user>`, **либо** альтернативно — отдельные read-only Deploy Keys без копирования личного ключа). Проверить `ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes git@github.com` от `tloom_teachloom`, `tloom_presupdate` и `tloom_loomupdate` (успешная аутентификация, exit 1 от GitHub с текстом `You've successfully authenticated`).
- [x] 2.2 `[ROOT]` Настроить общую POSIX-группу для `/var/projects` и `/var/projects/eashesterikova` (по подтверждённому решению: создать `projects` и добавить `teachloom`, `presupdate`, `loomupdate`, **либо** использовать существующую `users`). Применить `chgrp` и `chmod 2775` к `/var/projects`, затем `chgrp -R`, `find ... -type d -exec chmod 2775 {} +` и `find ... -type f -exec chmod g+rw {} +` к `/var/projects/eashesterikova` (сохраняя биты `x` и `o+rX`). Проверить `stat` каталогов, `id` в новых SSH-сессиях всех трёх пользователей и отсутствие ложного `filemode`-diff в `git status`.
- [x] 2.3 `[ROOT]` Настроить `pull.rebase = true` и `safe.directory = /var/projects/eashesterikova` (без маски `*`) в `/etc/gitconfig` (либо в `~/.gitconfig` всех трёх пользователей, если выбран вариант без root). В самом репозитории `/var/projects/eashesterikova` (под `teachloom`) выполнить `git config pull.rebase true` и `git config core.sharedRepository group`. Проверить от `tloom_teachloom`, `tloom_presupdate` и `tloom_loomupdate`: `git -C /var/projects/eashesterikova status` (exit 0, чисто) и `git -C /var/projects/eashesterikova config --get pull.rebase` (`true`).

## 3. GitHub Actions workflow

- [x] 3.1 Создать `/srv/PresentationMaster/.github/workflows/deploy-projects.yml` по `design.md`: триггер `push` в `main` (и `workflow_dispatch`, если подтверждено), `permissions: {}`, `concurrency` с `cancel-in-progress: false`, `timeout-minutes: 5`, чистый `openssh-client` с временным ключом и `known_hosts` в `$RUNNER_TEMP` (удаление в `trap`), `StrictHostKeyChecking=yes`, все параметры из `secrets.*` без вывода IP/порта/секретов и без `ssh -v`, проверка чистоты `git status --porcelain` и выполнение `git pull --rebase origin main` на сервере от `presupdate` без root. Проверить YAML-синтаксис локально (например, через `python3 -c 'import yaml; ...'` или `yamllint`).
- [x] 3.2 Закоммитить и запушить `.github/workflows/deploy-projects.yml` в `main` репозитория `/srv/PresentationMaster` по SSH (при наличии разрешения пользователя). Дождаться завершения запуска через `gh run list` / `gh run watch -R igor-526/PresentationMaster` (`conclusion=success`) и проверить логи `gh run view <run_id> --log` на отсутствие утечек секретов, IP и порта.

## 4. End-to-end проверка синхронизации и откат

- [x] 4.1 Создать тестовый проект `/srv/PresentationMaster/output/test_ci_sync/index.html` (минимальный HTML, без `meta.json`), закоммитить и запушить в `main` по SSH. Дождаться `conclusion=success` через `gh run watch -R igor-526/PresentationMaster` и проверить на сервере: наличие `/var/projects/eashesterikova/output/test_ci_sync/index.html`, совпадение `git rev-parse HEAD`, группу/права (`2775`/`g+rw`) и чистый `git status`.
- [x] 4.2 Откатить тестовый проект отдельным коммитом в `main` (`git rm -r output/test_ci_sync && git commit` или `git revert --no-edit <sha>`) и запушить по SSH. Дождаться `conclusion=success` через `gh run watch -R igor-526/PresentationMaster` и проверить на сервере от всех трёх пользователей: отсутствие `/var/projects/eashesterikova/output/test_ci_sync`, совпадение `HEAD`, чистый `git status` (exit 0).

## 5. Документация TeachLoom и приёмка

- [x] 5.1 Обновить `/srv/TeachLoom/docs/CHANGELOG.md` (только в секции `## Не выпущено`, без смены версии) и при необходимости добавить краткую ссылку на `.infra/docs` в `README.md` (без IP-адресов, нестандартного порта и секретов).
- [x] 5.2 Проверить в `/srv/TeachLoom`: сохранность незакоммиченных файлов задачи `002_projects_read`, неизменность `sha256sum` защищённых файлов (`AGENTS.md`, `Makefile`, `services/backend/Makefile`, `docs/tasks/003_ifnrastructure_and_projects_cicd.md`, `openspec/config.yaml`), отсутствие IP/порта/секретов в `git diff`. Зафиксировать фактические команды, exit code и результаты в секции `## Backend` брифа `docs/briefs/003_ifnrastructure_and_projects_cicd.md` и передать router на `quality_gate`.

## Workflow follow-up

- Синхронизация main specs, архивация change, коммиты и теги в `/srv/TeachLoom` выполняются только по отдельной прямой команде пользователя.
