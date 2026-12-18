# Proposal

## Why

Сейчас обновление каталога презентаций `/var/projects/eashesterikova` на сервере выполняется вручную под пользователем `teachloom`, другие сервисные учётные записи (`presupdate`, `loomupdate`) не имеют прав записи и доступа к GitHub, а описание инфраструктуры сервера нигде не зафиксировано. Это мешает автоматизировать доставку презентаций из `igor-526/PresentationMaster` и масштабировать развёртывание на будущих пользователей TeachLoom.

## What Changes

- Исключить каталог `.infra/` из отслеживания git в `/srv/TeachLoom/.gitignore` и подготовить локальную (некоммитируемую) документацию о сервере в `/srv/TeachLoom/.infra/docs/` (без приватных ключей, токенов и паролей).
- Настроить SSH-доступ к GitHub на сервере для `presupdate` и `loomupdate` (копирование ключа `github_ed25519` и конфигурации от `teachloom` по требованию задачи с `known_hosts` и правами `0600`, либо альтернативно — отдельные read-only Deploy Keys после подтверждения пользователя).
- Настроить совместный доступ к `/var/projects` и `/var/projects/eashesterikova` для `teachloom`, `presupdate` и `loomupdate` через POSIX-группу, `setgid`, `core.sharedRepository=group` и `safe.directory` с заделом под будущие установки `/var/projects/<user>`.
- Включить стратегию `git pull --rebase` (`pull.rebase = true`) для репозитория `/var/projects/eashesterikova` и на уровне конфигурации сервера.
- Добавить GitHub Actions workflow `.github/workflows/deploy-projects.yml` в репозиторий `igor-526/PresentationMaster` (триггер `push` в `main`, `concurrency`, подключение по SSH под `presupdate` с использованием GitHub Secrets и `SSH_KNOWN_HOSTS`, выполнение `git pull --rebase origin main` без root).
- Спроектировать набор GitHub Secrets для `igor-526/PresentationMaster` с отдельным SSH-ключом для GitHub Actions (без переиспользования личного ключа GitHub и локального ключа `tloom_presupdate`).
- Выполнить end-to-end проверку синхронизации через тестовый проект с единственным `index.html` в `output/` и последующий откат отдельным коммитом.
- Обновить `docs/CHANGELOG.md` (только в секции «Не выпущено») и при необходимости обзорную документацию без публикации чувствительных IP-адресов и портов.

## Capabilities

### New Capabilities

- `projects-cicd`: автоматическая доставка обновлений презентаций на сервер по `push` в `main`, настройка прав совместного доступа к `/var/projects/<user>`, политики `git` (`rebase`, `sharedRepository`, `safe.directory`) и SSH-аутентификации для CI/CD.
- `infra-docs`: хранение некоммитируемой эксплуатационной документации о сервере в `/srv/TeachLoom/.infra/docs/` с обязательным игнорированием `.infra/` в `.gitignore`.

### Modified Capabilities

Нет (существующих main specs в `openspec/specs/` нет).

## Impact

- `/srv/TeachLoom`: `.gitignore`, некоммитируемый каталог `.infra/docs/`, `docs/CHANGELOG.md` (при необходимости `README.md` / `docs/instructions/`). Код `services/backend`, `services/frontend`, БД, `Makefile`, `services/backend/Makefile` и незакоммиченные файлы задачи `002_projects_read` не затрагиваются.
- `/srv/PresentationMaster` (удалённый репозиторий `igor-526/PresentationMaster`, публичный): новый файл `.github/workflows/deploy-projects.yml`, GitHub Repository Secrets (устанавливаются пользователем до реализации), два служебных коммита в `main` для тестирования и отката.
- Удалённый сервер (алиасы `tloom_teachloom`, `tloom_presupdate`, `tloom_loomupdate`): `~/.ssh` пользователей, системная/глобальная и локальная конфигурация `git`, групповые права и `setgid` на `/var/projects` и `/var/projects/eashesterikova`. Часть шагов требует root-доступа через `screen`-сессию `root` под `teachloom` (`sudo su`).
