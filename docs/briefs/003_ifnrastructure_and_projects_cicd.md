# Бриф: 003_ifnrastructure_and_projects_cicd

## Общий контекст — владелец router
- Задача: `docs/tasks/003_ifnrastructure_and_projects_cicd.md`; предлагаемый change: `003-infrastructure-and-projects-cicd` (имя файла задачи содержит опечатку `ifnrastructure`; имя брифа совпадает с именем задачи без расширения).
- Область: организация доставки обновлений презентаций (контекст `/srv/PresentationMaster`, документация о сервере в `.infra/docs` с добавлением `.infra` в `.gitignore`, SSH-доступ `tloom_teachloom` / `tloom_presupdate` / `tloom_loomupdate`, директория `/var/projects/eashesterikova` с учётом будущих установок, стратегия `git` `rebase`, копирование SSH-ключа GitHub, GitHub Actions workflow на `push` в `main` с `git pull origin main`, план тестирования с `index.html` и откатом отдельным коммитом, проектирование списка GitHub Secrets).
- **Особое условие остановки:** задача содержит явную просьбу пользователя: «Построй план по реализации описанного и остановись. Спроектируй, какие GitHub Secrets понадобятся. До реализации я их установлю.» После завершения `planner` автономный переход в `backend` **не выполняется** — router передаёт план и проектирование GitHub Secrets пользователю и ждёт команды после установки секретов.
- Исходная база (18.12.2026):
  - `git rev-parse HEAD` (exit 0): `27524fa6db37af3486609d8a548d0022e14ae4d3` (ветка `main`).
  - `git status --porcelain=v1 -uall` (exit 0) — содержит незакоммиченные изменения предыдущей задачи `002_projects_read` (15 `M`, 1 `D`, 17 `??`):
    - ` M .agents/skills/project-pipeline/SKILL.md`
    - ` M .docker-compose/docker-compose.backend.yml`
    - ` M README.md`
    - ` M agents/backend.md`
    - ` M agents/planner.md`
    - ` M agents/quality_gate.md`
    - ` M docs/CHANGELOG.md`
    - ` M docs/instructions/backend.md`
    - ` M services/backend/.env.example`
    - ` M services/backend/src/core/protocols/repositories/__init__.py`
    - ` D services/backend/src/core/protocols/repositories/base_repository.py`
    - ` M services/backend/src/core/schemas/api/__init__.py`
    - ` M services/backend/src/core/services/__init__.py`
    - ` M services/backend/src/depends/services.py`
    - ` M services/backend/src/main.py`
    - ` M services/backend/src/settings.py`
    - `?? docs/briefs/002_projects_read.md`
    - `?? docs/tasks/002_projects_read.md`
    - `?? docs/tasks/003_ifnrastructure_and_projects_cicd.md`
    - `?? openspec/changes/002-projects-read/.openspec.yaml`
    - `?? openspec/changes/002-projects-read/design.md`
    - `?? openspec/changes/002-projects-read/proposal.md`
    - `?? openspec/changes/002-projects-read/specs/projects-read/spec.md`
    - `?? openspec/changes/002-projects-read/tasks.md`
    - `?? services/backend/src/api/projects.py`
    - `?? services/backend/src/core/protocols/repositories/base_repository_protocol.py`
    - `?? services/backend/src/core/protocols/utils_protocol.py`
    - `?? services/backend/src/core/schemas/api/projects.py`
    - `?? services/backend/src/core/services/projects_service.py`
    - `?? services/backend/src/depends/utils.py`
    - `?? services/backend/src/utils/projects.py`
    - `?? services/backend/tests/api/test_projects.py`
    - `?? services/backend/tests/unit/test_projects_settings.py`
  - `sha256sum` защищённых файлов (exit 0):
    - `.gitignore` — `390cfc02d7299bda7609a7732860dba1d61f1303a91013fd9fa1fad4e9468b67`
    - `AGENTS.md` — `c241cb89066dece5f538bcf0c71811001dea1ef281e95755175d062f329d7630`
    - `Makefile` — `8d63e195d8ab7e66c8813d07cb7bccd6e87ccbbf7db83b2a56314a950da463dd`
    - `docs/tasks/003_ifnrastructure_and_projects_cicd.md` — `d4462a422a5c18a5ef36a42e8eb093aaa72da313f8b92d37d81a57926f39114c`
    - `openspec/config.yaml` — `ee7f819901be5310376a4b6368feab4b170c6b220852cb205c24930925ee8fae`
    - `services/backend/Makefile` — `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`
- Запреты:
  - Сохранять исходный dirty diff и untracked файлы задачи `002_projects_read`, не откатывать и не присваивать.
  - Не изменять `Makefile`, `services/backend/Makefile`, `AGENTS.md`, `docs/tasks/003_ifnrastructure_and_projects_cicd.md`, `openspec/config.yaml`, `docs/briefs/002_projects_read.md`, `openspec/changes/002-projects-read/`.
  - На этапе планирования не выполнять реализацию (никаких правок `.gitignore`, `.infra/`, `.github/workflows/`, `/srv/PresentationMaster`, удалённого сервера, секретов GitHub).
  - Инспекция `/srv/PresentationMaster`, удалённого сервера по SSH и `gh` — строго в режиме read-only.
  - Никаких секретов, приватных SSH-ключей, токенов или содержимого `.env` в брифе, OpenSpec и ответах (только имена секретов, пути, публичные/нечувствительные метаданные и при необходимости отпечатки/типы).
  - Без sync main specs, архивации, коммитов, тегов, новых веток и выпуска.
- Критерии приёмки этапа планирования:
  - Проведён read-only разбор `/srv/PresentationMaster` (структура, git remote, ветки, наличие workflows), SSH-конфига/доступа к целевому серверу (пользователи, права на `/var/projects/eashesterikova`, текущая настройка git, SSH-ключи без чтения приватных), состояния `gh` и `.gitignore` / `.docker-compose/` / `docs/instructions/` в `/srv/TeachLoom`.
  - Подготовлен и провалидирован OpenSpec change `openspec/changes/003-infrastructure-and-projects-cicd/` (или обоснованное решение, почему/какие артефакты созданы; на русском языке со структурными заголовками и `SHALL`/`MUST` на английском; strict-валидация `openspec validate ... --strict`).
  - Сформирован подробный пошаговый план реализации, включая разделение ответственности (что выполняется в `/srv/TeachLoom`, что в `/srv/PresentationMaster`, что на удалённом сервере, какие шаги требуют root-сессии `screen` `root` под `teachloom`), write scope и проверяемую приёмку для `backend`.
  - Чётко спроектированы GitHub Secrets (в каком репозитории, точные имена, назначение, формат значения, как сгенерировать/получить, альтернативы/рекомендации по безопасности — например, отдельный deploy-ключ для `presupdate`, `SSH_KNOWN_HOSTS`, `SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY` и т.д.).
  - Зафиксированы все реальные открытые вопросы / неоднозначности (например, точный репозиторий для workflow, имена хостов/пользователей, расхождения `teachloom` vs `tloom_teachloom`, стратегия синхронизации `output/` vs корень `/srv/PresentationMaster`, доступность SSH).
- Окружение: `/srv/TeachLoom`, дата проверки 18.12.2026; сведения о сервере, SSH и `/srv/PresentationMaster` уточняются planner в read-only режиме.
- Статус передачи и текущая роль: 18.12.2026, Проход 6 — синхронизировано в `openspec/specs/` (`infra-docs`, `projects-cicd`) и архивировано в `openspec/changes/archive/2026-12-18-003-infrastructure-and-projects-cicd/` по прямой команде пользователя. Коммит, bump версии, тег, push и смена ветки **не** запрашивались и **не** выполнялись.

## Правила совместного заполнения
Каждая роль дополняет только свою секцию узким patch с датой и номером прохода по `docs/briefs/EXAMPLE.md`. Старые проходы и чужие записи не стираются.

## Router
### Проход 1 — 18.12.2026
- Маршрут: `router → planner → [STOP по явной просьбе задачи: план + GitHub Secrets до реализации]`.
- Зафиксирован исходный baseline `/srv/TeachLoom` (`HEAD` `27524fa6db37af3486609d8a548d0022e14ae4d3`, полный `git status --porcelain=v1 -uall` с незакоммиченным хвостом `002_projects_read`, `sha256sum` защищённых файлов).
- Создан бриф `docs/briefs/003_ifnrastructure_and_projects_cicd.md` с секциями для всех ролей.
- Назначена роль `planner`. Write scope `planner`: только `openspec/changes/003-infrastructure-and-projects-cicd/**` (не трогать `002-projects-read` и `openspec/config.yaml`) и секция `## Planner` в `docs/briefs/003_ifnrastructure_and_projects_cicd.md`.
- Ожидается от `planner`: read-only исследование окружения, валидный change, детальный план реализации (включая шаги с root и тестирование с `index.html` + откатом), проектирование GitHub Secrets, список открытых вопросов/рисков (если есть) и handoff для будущего `backend` без его запуска.

### Проход 2 — 18.12.2026
- Получен отчёт `planner` (`Hilbert`, `01a2883f-dfa4-7242-bce9-6abbd0c826b5`): read-only инспекция выполнена, создан OpenSpec change `openspec/changes/003-infrastructure-and-projects-cicd/` (6 файлов, 12 открытых чекбоксов в `tasks.md`), по отчёту `planner` `openspec validate 003-infrastructure-and-projects-cicd --strict` → `exit 0` и `openspec status --change 003-infrastructure-and-projects-cicd` → `exit 0` (`4/4 artifacts complete`), секция `## Planner` обновлена, спроектированы 6 GitHub Secrets и зафиксированы 7 открытых вопросов.
- Собственная координационная проверка `router` (`exit 0`):
  - `git rev-parse HEAD`: `27524fa6db37af3486609d8a548d0022e14ae4d3` (совпал с baseline).
  - `git status --porcelain=v1 -uall`: к исходному dirty diff задачи `002_projects_read` (15 `M`, 1 `D`, 17 `??`) добавлены только этот бриф и 6 файлов в `openspec/changes/003-infrastructure-and-projects-cicd/` (`.openspec.yaml`, `proposal.md`, `design.md`, `tasks.md`, `specs/infra-docs/spec.md`, `specs/projects-cicd/spec.md`).
  - `sha256sum` защищённых файлов (`.gitignore`, `AGENTS.md`, `Makefile`, `docs/tasks/003_ifnrastructure_and_projects_cicd.md`, `openspec/config.yaml`, `services/backend/Makefile`): полностью совпали с baseline.
  - `git -C /srv/PresentationMaster status -s`: пустой.
  - В брифе добавлена секция `## Planner → ### Проход 1 — 18.12.2026`; секции `## Backend` и `## Quality_gate` пусты.
- Решение: автономный переход в `backend` **не выполняется** (явный `STOP` из `docs/tasks/003_ifnrastructure_and_projects_cicd.md`). План, таблица GitHub Secrets, инструкция подготовки и открытые вопросы передаются пользователю. После получения подтверждения и ответов: при изменении требований (например, Deploy Keys вместо копирования личного ключа, выбор группы) — короткий возврат в `planner` для правки change, затем делегирование `backend` и `quality_gate`.

### Проход 3 — 18.12.2026
- Получены ответы пользователя на открытые вопросы:
  1. SSH-ключ GitHub на сервере: риск принят, копировать `github_ed25519` от `teachloom` к `presupdate` и `loomupdate` (базовый вариант `design.md`).
  2. Группа доступа: создать выделенную группу `projects` и включить в неё `teachloom`, `presupdate`, `loomupdate`.
  3. Все 6 параметров хранить в Repository secrets (не в Variables и не в YAML).
  4. Добавить `workflow_dispatch`; падать при грязной рабочей копии без `--autostash`.
  5. Коммиты и `git push origin main` по SSH в `igor-526/PresentationMaster` (workflow + тест + откат) разрешены.
  6. Root-сессия `screen` `16828.root` под `teachloom` (с `sudo su`) актуальна.
  7. Масштабирование на будущее: отдельные репозитории.
- Проверка предусловий `router` (`exit 0`): `gh secret list -R igor-526/PresentationMaster` подтвердил наличие 6 секретов (`DEPLOY_PATH`, `SSH_HOST`, `SSH_KNOWN_HOSTS`, `SSH_PORT`, `SSH_PRIVATE_KEY`, `SSH_USER`); строка `SSH_KNOWN_HOSTS` верифицирована через `ssh-keygen -lf` (`SHA256:QaEHIGYVioUAAtUk1VbOdmPXVIJK1yLEKfVfNDmwqlM`). Однако файла `~/.ssh/gha_presupdate_ed25519*` на локальной машине и на сервере не было, а в `/home/presupdate/.ssh/authorized_keys` присутствовал только 1 ключ (`SHA256:V9sLNsbtS+FOhX2RC7VTlDmjsPUSUScSsq1Njom6xVc`).
- Пользователь прямо выбрал вариант **1**: создать новую пару `~/.ssh/gha_presupdate_ed25519` на локальной машине, добавить её `.pub` в `/home/presupdate/.ssh/authorized_keys` второй строкой (с ограничениями `no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty`, не удаляя существующий ключ), перезаписать секрет `SSH_PRIVATE_KEY` в `igor-526/PresentationMaster` через `gh secret set` и сразу запустить реализацию `backend` → `quality_gate`.
- Координационная проверка baseline (`exit 0`): `sha256sum` всех 6 защищённых файлов без изменений, `git status --porcelain=v1 -uall` — 41 строка (исходные `002_projects_read` + этот бриф + 6 файлов change `003-infrastructure-and-projects-cicd`).
- Change `003-infrastructure-and-projects-cicd` полностью совместим с принятыми решениями; возврат в `planner` не требуется.
- Делегировано роли `backend`. Write scope `backend`: `/home/igor/.ssh/gha_presupdate_ed25519{,.pub}`, GitHub Secret `SSH_PRIVATE_KEY` в `igor-526/PresentationMaster`, `/srv/TeachLoom/.gitignore`, `/srv/TeachLoom/.infra/docs/**`, `/srv/TeachLoom/docs/CHANGELOG.md` (только `## Не выпущено`), при необходимости `/srv/TeachLoom/README.md`, чекбоксы `openspec/changes/003-infrastructure-and-projects-cicd/tasks.md`, секция `## Backend` в этом брифе, `/srv/PresentationMaster/.github/workflows/deploy-projects.yml` (+ временный `output/test_ci_sync/index.html` с откатом, коммиты и `git push origin main` по SSH), удалённый сервер (`tloom_*`, включая `/home/presupdate/.ssh/authorized_keys` и root-шаги через `screen` `root` под `teachloom` с `sudo su`). После завершения и доказательств `backend` — передача на независимый `quality_gate`.

### Проход 4 — 18.12.2026
- Получен отчёт `backend` (`Socrates`, `01a2885f-67f8-7550-a5c7-40ff0e88293a`): по отчёту исполнителя выполнен Шаг 0 (создана пара `~/.ssh/gha_presupdate_ed25519{,.pub}`, добавлена второй строкой в `/home/presupdate/.ssh/authorized_keys` с ограничениями, обновлён секрет `SSH_PRIVATE_KEY`), выполнены и отмечены `[x]` все 12 задач `1.1` → `5.2`, прошли 3 прогона workflow (`50262250371`, `50262384457`, `50262519964` — `success`), заполнена секция `## Backend → ### Проход 1 — 18.12.2026`. `make format`/`make lint`/`make test` не запускались, так как код сервисов не менялся.
- Собственная координационная проверка `router` (`exit 0`):
  - `git rev-parse HEAD`: `233fc4d2ee00f7e79694eb2e4acd77b51bf20535` (`233fc4d Fri Dec 18 12:00:22 2026 +0300 Igor Ter-Pogosian: Add read-only projects API (002-projects-read)`). Пользователь внешним коммитом закоммитил и архивировал предыдущую задачу `002_projects_read` поверх исходного `27524fa`.
  - `git status --porcelain=v1 -uall`: только `M .gitignore`, `M README.md`, `M docs/CHANGELOG.md` и untracked `docs/briefs/003_ifnrastructure_and_projects_cicd.md`, `docs/tasks/003_ifnrastructure_and_projects_cicd.md`, 6 файлов `openspec/changes/003-infrastructure-and-projects-cicd/**` (строго в пределах выданных write scope).
  - `sha256sum`: неизменны `AGENTS.md`, `Makefile`, `docs/tasks/003_ifnrastructure_and_projects_cicd.md`, `openspec/config.yaml`, `services/backend/Makefile`; `.gitignore` изменён (`ed194fd0eb333339e1a970d515e587c99e720f343d9e11e31027c86789cf8ee5`).
  - `/srv/PresentationMaster`: `git status -s` пуст; `git log -n 4 --oneline` — 3 коммита поверх `21a0004` (`130c2f3`, `0aa88eb`, `ef8b7df`).
  - В брифе добавлена секция `## Backend → ### Проход 1 — 18.12.2026`; секция `## Quality_gate` пуста.
- Делегировано независимой роли `quality_gate`. Write scope `quality_gate`: **только** секция `## Quality_gate` в `docs/briefs/003_ifnrastructure_and_projects_cicd.md`. Запрещено изменять любые файлы репозиториев, `.infra/`, сервер, секреты GitHub, change, а также выполнять `sync`, архивацию, коммиты, теги и выпуск.

### Проход 5 — 18.12.2026
- Получен отчёт независимого `quality_gate` (`Kuhn`, `01a28868-6571-7971-862e-cd7914a2fc6c`) и запись в `## Quality_gate → ### Проход 1 — 18.12.2026`: вердикт **PASS**, дефектов нет. Отмечены 3 минорных наблюдения без блокировки (внешние файлы `docs/tasks/004_frontend.md` и `docs/briefs/004_frontend.md`; формулировка про отсутствие main specs в `proposal.md` до внешнего коммита `233fc4d`; документированный риск копирования `github_ed25519` с рекомендацией перейти на Deploy Keys).
- Собственная финальная координационная проверка `router` (`exit 0`):
  - `git rev-parse HEAD`: `233fc4d2ee00f7e79694eb2e4acd77b51bf20535` (без изменений относительно Прохода 4).
  - `git status --porcelain=v1 -uall`: `M .gitignore`, `M README.md`, `M docs/CHANGELOG.md`, `?? docs/briefs/003_ifnrastructure_and_projects_cicd.md`, `?? docs/tasks/003_ifnrastructure_and_projects_cicd.md`, 6 файлов `openspec/changes/003-infrastructure-and-projects-cicd/**`, а также внешние нетронутые `?? docs/briefs/004_frontend.md` и `?? docs/tasks/004_frontend.md`.
  - `sha256sum`: все 5 неизменяемых защищённых файлов (`AGENTS.md`, `Makefile`, `docs/tasks/003_ifnrastructure_and_projects_cicd.md`, `openspec/config.yaml`, `services/backend/Makefile`) совпадают с baseline; `.gitignore` — `ed194fd0eb333339e1a970d515e587c99e720f343d9e11e31027c86789cf8ee5`.
  - `/srv/PresentationMaster`: `git status -s` пуст.
  - В брифе добавлена секция `## Quality_gate → ### Проход 1 — 18.12.2026`.
- Завершение прохода DAG (`router → planner → backend → quality_gate → PASS`). Синхронизация main specs, архивация change, коммиты, теги, выпуск и закрытие задачи в `/srv/TeachLoom` **не выполнялись** (требуют отдельной прямой команды пользователя). Итог передан пользователю.

### Проход 6 — 18.12.2026 (завершение: sync, archive)
- Получена прямая команда пользователя: «Синхронизируй и заархивируй change 001 и 003».
- Проверены prerequisites (`completion` skill) для `003-infrastructure-and-projects-cicd`: фактический вердикт **PASS** в `## Quality_gate → ### Проход 1 — 18.12.2026`, открытых дефектов нет (только 3 минорных неблокирующих наблюдения).
- Зафиксирован `HEAD` (`8a0c22877dcf9208967a45884e6c0b7aa81e86cd`) и контрольные суммы защищённых/dirty файлов (`Makefile`, `services/backend/Makefile`, `.gitignore`, `README.md`, `docs/CHANGELOG.md` — не изменялись).
- **Синхронизация main specs (`openspec-sync-specs`):**
  - `openspec list --json` (exit `0`, `completedTasks: 12`, `totalTasks: 12`, `status: "complete"`), `openspec status --change "003-infrastructure-and-projects-cicd" --json` (exit `0`, `isComplete: true`), `openspec instructions archive --change "003-infrastructure-and-projects-cicd" --json` (exit `0`, `lifecycle`/`lifecycleError` отсутствуют), `openspec instructions specs --change "003-infrastructure-and-projects-cicd" --json` (exit `0`, `rules` отсутствуют);
  - созданы новые main specs по 2 delta specs (заголовки `# <capability> Specification` и `## Requirements`, дословный перенос `## Purpose` и всех требований/сценариев):
    - `openspec/specs/infra-docs/spec.md` (2 требования);
    - `openspec/specs/projects-cicd/spec.md` (6 требований);
  - `diff -u` между каждой delta и созданной main spec подтвердил различия только в строках `# Spec Delta` → `# <capability> Specification` и `## ADDED Requirements` → `## Requirements`;
  - `openspec validate --specs` (exit `0`) и `openspec validate --specs --strict` (exit `0`) → `Totals: 6 passed, 0 failed (6 items)`.
- **Архивирование (`openspec-archive-change`):**
  - проверено отсутствие `openspec/changes/archive/2026-12-18-003-infrastructure-and-projects-cicd`;
  - выполнен `mv /srv/TeachLoom/openspec/changes/003-infrastructure-and-projects-cicd /srv/TeachLoom/openspec/changes/archive/2026-12-18-003-infrastructure-and-projects-cicd` (exit `0`, перенесены все 6 файлов включая `.openspec.yaml`);
  - `openspec list --specs` (exit `0`) → 6 main specs (`infra-docs`: 2, `projects-cicd`: 6);
  - `openspec list --json` (exit `0`) → `003-infrastructure-and-projects-cicd` отсутствует среди активных changes (остались `001-init` и `005-teacher-access-system`).
- **Версионирование и git:** выпуск не запрошен; изменения оставлены в `docs/CHANGELOG.md` под «Не выпущено». Неразрешённые и невыполненные действия: git commit, bump версии, release commit, создание тега, смена ветки, `git push`. Исходный dirty diff (`.gitignore`, `README.md`, `docs/CHANGELOG.md`), файлы `005-teacher-access-system` и `docs/tasks/006_projects_access.md` не затрагивались.

## Planner
### Проход 1 — 18.12.2026
- **Проверка baseline** (18.12.2026, exit 0):
  - `git rev-parse HEAD`: `27524fa6db37af3486609d8a548d0022e14ae4d3` — совпал с `## Общий контекст`.
  - `git status --porcelain=v1 -uall`: 15 `M`, 1 `D`, 18 `??` (все 15 `M`, 1 `D` и 17 `??` совпадают с `## Общий контекст`, плюс сам `?? docs/briefs/003_ifnrastructure_and_projects_cicd.md`).
  - `sha256sum` всех 6 защищённых файлов (`.gitignore`, `AGENTS.md`, `Makefile`, `docs/tasks/003_ifnrastructure_and_projects_cicd.md`, `openspec/config.yaml`, `services/backend/Makefile`) — полностью совпали.
- **Read-only инспекция окружения** (собственные проверки; все SSH-проверки с `-o BatchMode=yes -o ConnectTimeout=5`):
  - `/srv/TeachLoom`: `git remote -v` пустой (exit 0); `.github/` отсутствует; `openspec list --json` (exit 0) — корень `/srv/TeachLoom`, активные changes `001-init`, `002-projects-read`; `openspec list --specs` (exit 0) — `No specs found.`. В `.docker-compose/docker-compose.backend.yml` и `services/backend/.env.example` `PROJECTS_PATH` по умолчанию `/srv/PresentationMaster/output` (read-only bind mount без `environment:`).
  - `/srv/PresentationMaster`: чистый `git status`, `origin = git@github.com:igor-526/PresentationMaster.git`, ветка `main`, `HEAD` `21a0004`, вложенных `.git` нет, `.github/` отсутствует (exit 2 на `ls .github`). Презентации и `meta.json` находятся в подкаталоге `output/` (5 каталогов занятий + `index.html`).
  - `gh auth status` (exit 0): аккаунт `igor-526`, протокол `ssh`, скоупы `admin:public_key`, `gist`, `read:org`, `repo` (без `workflow` — не мешает `git push` по SSH).
  - `gh repo view igor-526/PresentationMaster` (exit 0): `visibility: PUBLIC`, `isPrivate: false`, `defaultBranchRef: main`, `viewerPermission: ADMIN`. `gh secret list` (exit 0): пусто. `gh variable list` (exit 0): пусто. `environments` (exit 0): `0`.
  - Локальный `~/.ssh/config`: алиасы `github.com` (`User git`), `tloom_teachloom` (`User teachloom`), `tloom_presupdate` (`User presupdate`), `tloom_loomupdate` (`User loomupdate`); все три `tloom_*` используют общий нестандартный порт (реальные IP и порт здесь не приводятся и планируются только в gitignored `.infra/docs/`).
  - Удалённый сервер (`reagshsqby`, Ubuntu `26.04.1 LTS`, `git 2.53.0`, `screen`, `docker 29.10.2`, `docker ps -a` пуст, 2 vCPU / 1.9 GiB RAM / 28 GiB диск, свободно 25 GiB): `setfacl`/`getfacl` отсутствуют (`MISSING`). Отпечаток ED25519 host key: `SHA256:QaEHIGYVioUAAtUk1VbOdmPXVIJK1yLEKfVfNDmwqlM`.
  - Пользователи сервера (общая группа `users` (`gid=100`) включает `teachloom,presupdate,loomupdate`; у всех `umask 0002`):
    - `tloom_teachloom` (`teachloom`, `uid=1001`, `groups=teachloom,sudo,users,docker`): `SSH_EXIT=0`; `~/.ssh/config` имеет права `0664` (исправить на `0600`); `github_ed25519.pub` (`SHA256:T5sdEEZPZXeG87qRrmla/54LgNogIee6rgq2Ow3HfcQ`, отличается от локального); `known_hosts` содержит `github.com`; `ssh -T git@github.com` → exit 1 (`Hi igor-526! You've successfully authenticated...` — **личный ключ аккаунта, не Deploy Key**); `screen -ls` (exit 0) показывает существующую detached-сессию `16828.root` от `12/18/26 08:18:58`.
    - `tloom_presupdate` (`presupdate`, `uid=1002`, `groups=presupdate,users`): `SSH_EXIT=0`; в `~/.ssh` только `authorized_keys` (1 ключ, `SHA256:V9sLNsbtS+FOhX2RC7VTlDmjsPUSUScSsq1Njom6xVc`, совпадает с локальным `tloom_presupdate_ed25519.pub`); `ssh -T -o StrictHostKeyChecking=yes git@github.com` → exit 255 (`Host key verification failed`).
    - `tloom_loomupdate` (`loomupdate`, `uid=1003`, `groups=loomupdate,users,docker`): `SSH_EXIT=0`; в `~/.ssh` только `authorized_keys`; `ssh -T -o StrictHostKeyChecking=yes git@github.com` → exit 255.
  - `/var/projects` (`0755`, `teachloom:root`) и `/var/projects/eashesterikova` (`0775`, `teachloom:teachloom`): чистый клон `git@github.com:igor-526/PresentationMaster.git` (`main`, `21a0004`); `/etc/gitconfig` и `~/.gitconfig` у всех трёх пользователей отсутствуют (exit 128); `pull.rebase` и `core.sharedRepository` не заданы; для `presupdate` и `loomupdate` каталог `READABLE`, `NOT_WRITABLE`, `git status` → exit 128 (`fatal: detected dubious ownership`). Сервисов, читающих `/var/projects`, не обнаружено.
- **Созданные артефакты OpenSpec** (change `003-infrastructure-and-projects-cicd`, чекбоксы в `tasks.md` оставлены открытыми):
  - `openspec/changes/003-infrastructure-and-projects-cicd/.openspec.yaml`
  - `openspec/changes/003-infrastructure-and-projects-cicd/proposal.md`
  - `openspec/changes/003-infrastructure-and-projects-cicd/specs/projects-cicd/spec.md`
  - `openspec/changes/003-infrastructure-and-projects-cicd/specs/infra-docs/spec.md`
  - `openspec/changes/003-infrastructure-and-projects-cicd/design.md`
  - `openspec/changes/003-infrastructure-and-projects-cicd/tasks.md`
- **Проверки OpenSpec**:
  - `openspec instructions create --json` → exit 0 (`root.path: /srv/TeachLoom`).
  - `openspec new change 003-infrastructure-and-projects-cicd` → exit 0.
  - `openspec validate 003-infrastructure-and-projects-cicd --strict` → exit 0 (`Change '003-infrastructure-and-projects-cicd' is valid`).
  - `openspec status --change 003-infrastructure-and-projects-cicd` → exit 0 (`4/4 artifacts complete`).
- **Ключевые решения и проектирование GitHub Secrets**:
  - `.infra/` добавляется в `/srv/TeachLoom/.gitignore`; в `.infra/docs/` создаются `server.md`, `users-and-access.md`, `projects-cicd.md` (без приватных ключей/токенов/паролей).
  - Разведены два SSH-ключа: outbound (сервер → GitHub) и inbound (GitHub Actions → сервер, **новая отдельная** пара `ed25519` без passphrase).
  - Права доступа через POSIX-группу (рекомендуется выделенная `projects`, альтернатива `users`) + `setgid` `2775` + `chmod g+rw` для файлов (сохраняя execute-бит `x` и `o+rX`) + `core.sharedRepository=group` + точечный `safe.directory` (без `*`).
  - Стратегия `pull.rebase = true` локально в `/var/projects/eashesterikova` и системно в `/etc/gitconfig` (или `--global` у трёх пользователей).
  - Workflow `/srv/PresentationMaster/.github/workflows/deploy-projects.yml`: чистый `openssh-client` (без сторонних actions), `push` в `main` (+ опционально `workflow_dispatch`), `permissions: {}`, `concurrency` с `cancel-in-progress: false`, `StrictHostKeyChecking=yes`, проверка чистоты `git status --porcelain` без `--autostash`, `git pull --rebase origin main` от `presupdate` без root.
  - 6 Repository Secrets в `igor-526/PresentationMaster` (все в Secrets, т.к. репозиторий публичный): `SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`, `DEPLOY_PATH`.
  - Root-шаги (по алгоритму `screen` `root` под `teachloom` → `sudo su`, после подтверждения пользователя): копирование SSH-ключа GitHub (если не выбраны Deploy Keys), создание группы `projects` (если не выбрана `users`), `chgrp`/`chmod` на `/var/projects` и `/var/projects/eashesterikova`, настройка `/etc/gitconfig` (опционально).
- **Открытые вопросы и риски** (подробно в `design.md`):
  1. Копирование личного ключа `github_ed25519` (`igor-526`, write ко всем репо) vs отдельные read-only Deploy Keys (рекомендуется Deploy Keys).
  2. Выделенная группа `projects` (рекомендуется) vs существующая `users`.
  3. Хранение `SSH_HOST`, `SSH_PORT`, `SSH_USER`, `DEPLOY_PATH` в Secrets из-за публичности `igor-526/PresentationMaster`.
  4. Добавление `workflow_dispatch` и падение при dirty working tree без `--autostash`.
  5. Явное разрешение `backend` на коммиты и `git push origin main` в `/srv/PresentationMaster` (workflow + тестовый `index.html` + откат).
  6. Подтверждение актуальности существующей `screen`-сессии `16828.root` под `teachloom`.
  7. Будущая модель масштабирования (один репо или отдельные репо на преподавателей; не блокирует старт).
- **Handoff для `backend` (СТАРТ ЗАБЛОКИРОВАН ДО ПОДТВЕРЖДЕНИЯ ПОЛЬЗОВАТЕЛЯ)**:
  - **Остановка**: по явному требованию задачи автономный переход в `backend` **не выполняется**. Запуск возможен только после установки 6 GitHub Secrets, добавления публичного ключа GitHub Actions в `/home/presupdate/.ssh/authorized_keys`, ответов на открытые вопросы и команды пользователя.
  - **Входные файлы**: `docs/tasks/003_ifnrastructure_and_projects_cicd.md`, `docs/briefs/003_ifnrastructure_and_projects_cicd.md`, `openspec/changes/003-infrastructure-and-projects-cicd/{proposal,design,tasks}.md`, `specs/{projects-cicd,infra-docs}/spec.md`.
  - **Write scope `backend`**: `/srv/TeachLoom/.gitignore`, `/srv/TeachLoom/.infra/docs/**`, `/srv/TeachLoom/docs/CHANGELOG.md` (только `## Не выпущено`), при необходимости `/srv/TeachLoom/README.md`, секция `## Backend` в этом брифе, чекбоксы в `openspec/changes/003-infrastructure-and-projects-cicd/tasks.md`, `/srv/PresentationMaster/.github/workflows/deploy-projects.yml` (+ временный `output/test_ci_sync/index.html` с откатом, коммиты и `git push origin main` по SSH при подтверждении), удалённый сервер (`tloom_*`, root-шаги только после подтверждения пользователя).
  - **Запреты**: не трогать файлы задачи `002_projects_read`, `Makefile`, `services/backend/Makefile`, `AGENTS.md`, `openspec/config.yaml`, `docs/tasks/*`, `services/backend/**`, `services/frontend/**`; не читать `.env` и не логировать приватные ключи/IP/порт; не выполнять `sync` main specs, архивацию, коммиты, теги или выпуск в `/srv/TeachLoom`.
  - **Порядок шагов**: см. `openspec/changes/003-infrastructure-and-projects-cicd/tasks.md` (1.1 → 5.2).
  - **Критерии приёмки**: все 12 задач в `tasks.md` выполнены и подтверждены командами с exit code; оба тестовых прогона workflow (добавление и удаление `output/test_ci_sync/index.html`) завершились `success` без утечек в логах; `git status` чист и `pull.rebase=true` от всех трёх пользователей; `.infra/` игнорируется git; baseline `002_projects_read` и защищённые файлы не изменены.

## Backend
### Проход 1 — 18.12.2026
- **Baseline до начала работ** (exit 0):
  - `git rev-parse HEAD`: `27524fa6db37af3486609d8a548d0022e14ae4d3` (ветка `main`).
  - `git status --porcelain=v1 -uall`: 15 `M`, 1 `D`, 25 `??` (исходный незакоммиченный diff/untracked `002_projects_read`, бриф `003`, 6 файлов change `003-infrastructure-and-projects-cicd`).
  - `sha256sum`:
    - `.gitignore` — `390cfc02d7299bda7609a7732860dba1d61f1303a91013fd9fa1fad4e9468b67`
    - `AGENTS.md` — `c241cb89066dece5f538bcf0c71811001dea1ef281e95755175d062f329d7630`
    - `Makefile` — `8d63e195d8ab7e66c8813d07cb7bccd6e87ccbbf7db83b2a56314a950da463dd`
    - `docs/tasks/003_ifnrastructure_and_projects_cicd.md` — `d4462a422a5c18a5ef36a42e8eb093aaa72da313f8b92d37d81a57926f39114c`
    - `openspec/config.yaml` — `ee7f819901be5310376a4b6368feab4b170c6b220852cb205c24930925ee8fae`
    - `services/backend/Makefile` — `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594`
- **Примечание по внешнему изменению HEAD**: во время выполнения работ в `12:00:22 +0300` пользователь (`Igor Ter-Pogosian`) внешним коммитом `233fc4d2ee00f7e79694eb2e4acd77b51bf20535` («`Add read-only projects API (002-projects-read)`») закоммитил и архивировал задачу `002_projects_read` (в `openspec/changes/archive/2026-12-18-002-projects-read/`). Роль `backend` не трогала, не откатывала и не коммитила файлы `002_projects_read` и не выполняла коммиты/sync/archive/tag в `/srv/TeachLoom`.
- **Шаг 0 (отдельный ключ GitHub Actions)**:
  - `ssh-keygen -t ed25519 -a 100 -N "" -C "github-actions-presupdate" -f ~/.ssh/gha_presupdate_ed25519` (exit 0) → отпечаток `SHA256:1e9RO74iPXCaXzv3w+lp1YYvg/5asRxK3DlqG2lljNk github-actions-presupdate (ED25519)`.
  - Добавлен второй строкой в `/home/presupdate/.ssh/authorized_keys` с ограничениями `no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty ` (exit 0); права `0600`.
  - Проверка `tloom_presupdate`: `wc -l ~/.ssh/authorized_keys` → `2` (сохранён старый `SHA256:V9sLNsbtS+FOhX2RC7VTlDmjsPUSUScSsq1Njom6xVc` + новый `SHA256:1e9RO74iPXCaXzv3w+lp1YYvg/5asRxK3DlqG2lljNk`); вход новым ключом `ssh -i ~/.ssh/gha_presupdate_ed25519 -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=5 tloom_presupdate 'id'` (exit 0) → `uid=1002(presupdate) gid=1002(presupdate) groups=1002(presupdate),100(users)`.
  - `gh secret set SSH_PRIVATE_KEY -R igor-526/PresentationMaster < ~/.ssh/gha_presupdate_ed25519` (exit 0); обновлено `2026-12-18T08:59:27Z`, остальные 5 секретов не изменялись.
- **Выполнение задач `1.1` → `5.2`** (все 12 чекбоксов отмечены `[x]` в `openspec/changes/003-infrastructure-and-projects-cicd/tasks.md`):
  - **1.1**: `gh secret list -R igor-526/PresentationMaster` (exit 0) подтвердил 6 секретов (`DEPLOY_PATH`, `SSH_HOST`, `SSH_KNOWN_HOSTS`, `SSH_PORT`, `SSH_PRIVATE_KEY`, `SSH_USER`); `git -C /srv/PresentationMaster status` чист (`HEAD` `21a0004fe583c6f0750b13a556c3a2f49ebd9cfb`, `origin = git@github.com:igor-526/PresentationMaster.git`); `git -C /var/projects/eashesterikova status` на `tloom_teachloom` чист (exit 0); `screen -ls` подтвердил `16828.root`, проверка `id -u` внутри `screen` → `0`.
  - **1.2**: добавлено правило `.infra/` в `/srv/TeachLoom/.gitignore`; `git -C /srv/TeachLoom check-ignore -v .infra/docs/server.md` (exit 0) → `.gitignore:34:.infra/	.infra/docs/server.md`.
  - **1.3**: созданы `/srv/TeachLoom/.infra/docs/server.md`, `users-and-access.md`, `projects-cicd.md` по структуре `design.md` (с фактическими IP/портом только в `server.md`, без приватных ключей/токенов/паролей; зафиксированы отпечатки ключей, модель масштабирования — отдельные репозитории, `PROJECTS_PATH=/var/projects/eashesterikova/output`). `git status --porcelain=v1 -uall | grep -E '\.infra'` → пусто.
  - **2.1 (`[ROOT]` через `16828.root`, `RC=0`)**: исправлены права `/home/teachloom/.ssh/config` (`0600`), проверено `IdentityFile ~/.ssh/github_ed25519` и `known_hosts` (только 3 записи `github.com`: ED25519/RSA/ECDSA); скопированы `github_ed25519` (`0600`), `github_ed25519.pub` (`0644`), `config` (`0600`), `known_hosts` (`0600`) в `/home/presupdate/.ssh` и `/home/loomupdate/.ssh` с `chown <user>:<user>`. Проверка `ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes git@github.com` от всех трёх пользователей: `GH_SSH_RC=1`, `Hi igor-526! You've successfully authenticated, but GitHub does not provide shell access.`.
  - **2.2 (`[ROOT]`, `RC=0`)**: создана группа `projects` (`gid=1004`), добавлены `teachloom,presupdate,loomupdate`; применены `chgrp projects /var/projects && chmod 2775 /var/projects`, `chgrp -R projects /var/projects/eashesterikova`, `find ... -type d -exec chmod 2775 {} +`, `find ... -type f -exec chmod g+rw {} +` (с сохранением битов `x` и `o+rX`). `stat`: `2775 teachloom:projects` на обоих каталогах; `id` в новых SSH-сессиях всех трёх пользователей включает `1004(projects)`; ложного `filemode`-diff нет.
  - **2.3 (`[ROOT]` + `teachloom`, `RC=0` / exit 0)**: в `/etc/gitconfig` (`0644`) заданы `pull.rebase = true` и точечный `safe.directory = /var/projects/eashesterikova` (без `*`); в `/var/projects/eashesterikova` под `teachloom` заданы `pull.rebase = true` и `core.sharedRepository = group`. Временные файлы `/tmp/tloom_root_*` удалены внутри `16828.root` (`ls` → `No such file or directory`). От всех трёх пользователей `git status` → exit 0 (чисто), `pull.rebase=true`, `core.sharedRepository=group`.
  - **3.1**: создан `/srv/PresentationMaster/.github/workflows/deploy-projects.yml` (`push` в `main` + `workflow_dispatch`, `permissions: {}`, `concurrency: deploy-projects-main` с `cancel-in-progress: false`, `timeout-minutes: 5`, чистый `openssh-client` в `$RUNNER_TEMP` с `trap`, `StrictHostKeyChecking=yes`, без `ssh -v`, проверка `git status --porcelain` без `--autostash`, `git pull --rebase origin main`, `DEPLOY_PATH` экранируется через `printf '%q'` и передаётся позиционно в `bash -s --`). Проверка YAML (`python3 -c 'import yaml; ...'`) → exit 0 (`YAML_OK`).
  - **3.2 (прогон 1)**: коммит `130c2f30da6c03968a8f0af2daa537aa9d708705` («`ci: add workflow to sync presentations on main push`»), `git push origin main` по SSH (exit 0). Workflow `run_id=50262250371` (`event=push`, `status=completed`, `conclusion=success`). Лог (`9156` байт): утечек `SSH_HOST`/`SSH_PORT`/`SSH_USER`/`DEPLOY_PATH`/приватного ключа нет (`LEAKS: []`). На сервере: `HEAD` `130c2f30da6c03968a8f0af2daa537aa9d708705`, `.github` и `.github/workflows` → `2775 presupdate:projects`, `deploy-projects.yml` → `664 presupdate:projects`.
  - **4.1 (прогон 2)**: создан `/srv/PresentationMaster/output/test_ci_sync/index.html` (без `meta.json`), коммит `0aa88eb2ace0e8820451d13f22aac093a917b911`, push по SSH (exit 0). Workflow `run_id=50262384457` (`event=push`, `status=completed`, `conclusion=success`). Лог (`9116` байт): `LEAKS: []`. На сервере: `HEAD` `0aa88eb2ace0e8820451d13f22aac093a917b911`, `/var/projects/eashesterikova/output/test_ci_sync` → `2775 presupdate:projects`, `index.html` → `664 presupdate:projects`, `git status` чист.
  - **4.2 (прогон 3)**: откат `git revert --no-edit 0aa88eb2ace0e8820451d13f22aac093a917b911` → коммит `ef8b7df7ed8adec33bad1c3da0fb7c93e43d8b14`, push по SSH (exit 0). Workflow `run_id=50262519964` (`event=push`, `status=completed`, `conclusion=success`). Лог (`9123` байт): `LEAKS: []`. На сервере от всех трёх пользователей (`tloom_teachloom`, `tloom_presupdate`, `tloom_loomupdate`): `output/test_ci_sync` отсутствует (`ABSENT=OK`), `HEAD=ef8b7df7ed8adec33bad1c3da0fb7c93e43d8b14`, `git status` чист (exit 0), `pull.rebase=true`. `/srv/PresentationMaster` `git status -s` пуст.
  - **5.1**: обновлены `/srv/TeachLoom/docs/CHANGELOG.md` (только под `## Не выпущено`, записи `002_projects_read` и `001_init` сохранены, версия не менялась) и `/srv/TeachLoom/README.md` (добавлена краткая ссылка на `.infra/docs/` без IP/порта/секретов).
  - **5.2**: проверены `sha256sum`, `git status`, `git diff` и отсутствие утечек IP/порта/секретов в коммитируемых файлах и `.infra/docs/` (единственное совпадение `BEGIN OPENSSH PRIVATE KEY` — документированный плейсхолдер `planner` в `openspec/changes/003-infrastructure-and-projects-cicd/design.md:116`; реальных ключей/IP/порта в коммитируемых файлах нет; в `.infra/docs/` секретов нет).
- **Проверки сервисов**: код `services/backend/**` и `services/frontend/**` не изменялся, поэтому `make format`, `make lint` и `make test` в сервисах не требуются и не запускались.
- **Baseline после работ** (exit 0):
  - `git rev-parse HEAD`: `233fc4d2ee00f7e79694eb2e4acd77b51bf20535` (внешний коммит `002-projects-read` от `12:00:22 +0300`).
  - `git status --porcelain=v1 -uall`: только наши изменения `M .gitignore`, `M README.md`, `M docs/CHANGELOG.md` и untracked `docs/briefs/003_ifnrastructure_and_projects_cicd.md`, `docs/tasks/003_ifnrastructure_and_projects_cicd.md`, `openspec/changes/003-infrastructure-and-projects-cicd/**`.
  - `sha256sum`:
    - `.gitignore` — `ed194fd0eb333339e1a970d515e587c99e720f343d9e11e31027c86789cf8ee5` (изменён)
    - `AGENTS.md` — `c241cb89066dece5f538bcf0c71811001dea1ef281e95755175d062f329d7630` (без изменений)
    - `Makefile` — `8d63e195d8ab7e66c8813d07cb7bccd6e87ccbbf7db83b2a56314a950da463dd` (без изменений)
    - `docs/tasks/003_ifnrastructure_and_projects_cicd.md` — `d4462a422a5c18a5ef36a42e8eb093aaa72da313f8b92d37d81a57926f39114c` (без изменений)
    - `openspec/config.yaml` — `ee7f819901be5310376a4b6368feab4b170c6b220852cb205c24930925ee8fae` (без изменений)
    - `services/backend/Makefile` — `e5ad664251641a5a76d3a1308b875d399d89705e7f67bbd37fa4d8cb67cee594` (без изменений)
- **Изменённые/созданные файлы и ресурсы**:
  - Локально: `/home/igor/.ssh/gha_presupdate_ed25519{,.pub}`.
  - GitHub (`igor-526/PresentationMaster`): обновлён секрет `SSH_PRIVATE_KEY`; создано 3 коммита в `main` (`130c2f3`, `0aa88eb`, `ef8b7df`), оставлен `.github/workflows/deploy-projects.yml`.
  - `/srv/TeachLoom`: `.gitignore`, `.infra/docs/{server,users-and-access,projects-cicd}.md` (игнорируются git), `docs/CHANGELOG.md`, `README.md`, `openspec/changes/003-infrastructure-and-projects-cicd/tasks.md` (чекбоксы), `docs/briefs/003_ifnrastructure_and_projects_cicd.md` (`## Backend`).
  - Сервер (`reagshsqby`): `/home/presupdate/.ssh/authorized_keys`, `/home/{teachloom,presupdate,loomupdate}/.ssh/{config,github_ed25519,github_ed25519.pub,known_hosts}`, группа `projects` (`gid=1004`), права на `/var/projects` и `/var/projects/eashesterikova`, `/etc/gitconfig`, `/var/projects/eashesterikova/.git/config`.
- **Риски**:
  - По решению пользователя (Проход 3) на сервере скопирован личный ключ `github_ed25519` аккаунта `igor-526` для `presupdate` и `loomupdate` (риск принят; в `.infra/docs/users-and-access.md` зафиксирована рекомендация заменить на отдельные read-only Deploy Keys).
  - В `/srv/TeachLoom` `HEAD` сдвинулся внешним коммитом `233fc4d2ee00f7e79694eb2e4acd77b51bf20535` (задача `002_projects_read`) — `quality_gate` следует сверять diff относительно `233fc4d2ee00f7e79694eb2e4acd77b51bf20535`.
- **Handoff**: передано `router` для запуска независимого `quality_gate`. В `/srv/TeachLoom` `sync` main specs, архивация, коммиты, теги и выпуск не выполнялись.

## Quality_gate
### Проход 1 — 18.12.2026
- **Вердикт**: **PASS**
- **Независимые проверки (строго read-only; IP, порт и секреты не выводятся)**:
  1. **Baseline и diff `/srv/TeachLoom`**:
     - `git rev-parse HEAD` (exit 0): `233fc4d2ee00f7e79694eb2e4acd77b51bf20535` (ветка `main`, поверх `27524fa`).
     - `git show --stat --format=fuller 233fc4d2ee00f7e79694eb2e4acd77b51bf20535` (exit 0): 33 файла (`Igor Ter-Pogosian`, `2026-12-18 12:00:22 +0300`), все относятся исключительно к `002-projects-read` (включая `openspec/specs/projects-read/spec.md` и архив `openspec/changes/archive/2026-12-18-002-projects-read/`); файлы задачи `003` туда не попали.
     - `git status --porcelain=v1 -uall` (exit 0): `M .gitignore`, `M README.md`, `M docs/CHANGELOG.md`, `?? docs/briefs/003_ifnrastructure_and_projects_cicd.md`, `?? docs/tasks/003_ifnrastructure_and_projects_cicd.md`, `?? openspec/changes/003-infrastructure-and-projects-cicd/**` (6 файлов), а также внешний untracked `?? docs/tasks/004_frontend.md` (`mtime 12:08:05 +0300`, появился после обновления брифа `backend` `12:07:24 +0300`; не тронут).
     - `sha256sum` (exit 0): все 5 защищённых файлов (`AGENTS.md`, `Makefile`, `docs/tasks/003_ifnrastructure_and_projects_cicd.md`, `openspec/config.yaml`, `services/backend/Makefile`) полностью совпали с `## Общий контекст`; `.gitignore` — `ed194fd0eb333339e1a970d515e587c99e720f343d9e11e31027c86789cf8ee5` (изменён в write scope).
     - `git check-ignore -v .infra/docs/{server,users-and-access,projects-cicd}.md` (exit 0): все 3 файла игнорируются правилом `.gitignore:34:.infra/`.
     - `git diff .gitignore README.md docs/CHANGELOG.md` (exit 0): в `.gitignore` добавлено только `.infra/`; в `README.md` добавлена 1 краткая строка со ссылкой на `.infra/docs/` без markdown-линка (чтобы не была битой в свежем клоне), проверка относительных ссылок `README.md` (exit 0) → `README_BROKEN_LINKS: []`; в `docs/CHANGELOG.md` единственный заголовок `## Не выпущено`, версия не менялась, записи `002_projects_read` сохранены.
     - `git diff --stat services/` (exit 0): пуст (`services/backend/**` и `services/frontend/**` не изменялись; отсутствие запуска `make format`/`make lint`/`make test` обосновано).
  2. **Локальная документация `.infra/docs/`**:
     - Python-инспекция с маскированием `HostName`/`Port` из `ssh -G tloom_presupdate` (exit 0): присутствуют `server.md`, `users-and-access.md`, `projects-cicd.md`; в `git status` не видны. Содержат все требуемые разделы из `specs/infra-docs/spec.md` и `design.md` (ОС, ресурсы CPU/RAM/диск, ПО, SSH-алиасы, отпечатки host keys, пользователи/UID/GID/группы, права `/var/projects`, отпечатки inbound/outbound ключей, принятый риск копирования `github_ed25519` и рекомендация перейти на Deploy Keys, алгоритм root-доступа `screen` `root` под `teachloom` → `sudo su`, `PROJECTS_PATH=/var/projects/eashesterikova/output`, модель масштабирования — отдельные репозитории, список имён 6 GitHub Secrets, диагностика и ручной откат).
     - Приватные SSH-ключи, токены (`ghp_`, `github_pat_`, `Bearer `) и пароли отсутствуют (совпадения слова «парол» — только в предупреждениях о запрете хранения).
  3. **OpenSpec change**:
     - `openspec validate 003-infrastructure-and-projects-cicd --strict` → exit 0 (`Change '003-infrastructure-and-projects-cicd' is valid`).
     - `openspec status --change 003-infrastructure-and-projects-cicd` → exit 0 (`4/4 artifacts complete`).
     - Проверка чекбоксов `openspec/changes/003-infrastructure-and-projects-cicd/tasks.md` (exit 0): `checked=12`, `unchecked=0`.
     - Артефакты соответствуют принятым решениям пользователя (Проход 3).
  4. **Проверка на утечки IP / порта / ключей / пути**:
     - Python-скан с `HostName`/`Port` из `ssh -G tloom_presupdate` (exit 0): в `/srv/TeachLoom` (вне `.infra/` и `.git/`), `README.md`, `docs/CHANGELOG.md` реальные IP, порт, токены и ключи не найдены; два совпадения заголовка `PRIVATE KEY` проверены через `rg -n` (exit 0) — это документированный текстовый плейсхолдер в `openspec/changes/003-infrastructure-and-projects-cicd/design.md:116` и его упоминание в отчёте `backend` в `docs/briefs/003_ifnrastructure_and_projects_cicd.md:196`.
     - `/srv/PresentationMaster/.github/workflows/deploy-projects.yml`: `hits=[]` (нет IP, порта, приватного ключа, токенов, `presupdate`, `/var/projects/eashesterikova` и подстроки `eashesterikova`).
     - `gh run view <id> --log -R igor-526/PresentationMaster` (exit 0 для всех 3): `50262250371` (`9162` байт), `50262384457` (`9122` байт), `50262519964` (`9129` байт) — `hits=[]` во всех трёх логах.
  5. **Локальный SSH-ключ GitHub Actions и GitHub Secrets**:
     - `stat` и `ssh-keygen -lf` (exit 0): `/home/igor/.ssh/gha_presupdate_ed25519` (`600 igor:igor`), `.pub` (`644 igor:igor`), отпечаток `SHA256:1e9RO74iPXCaXzv3w+lp1YYvg/5asRxK3DlqG2lljNk` — отличается от `tloom_presupdate_ed25519` (`SHA256:V9sLNsbtS+FOhX2RC7VTlDmjsPUSUScSsq1Njom6xVc`) и локального `github_ed25519` (`SHA256:8lzAn/ILfHr+5SD6ozKeUgPjTM1Zm0KHIs0zCl0osA0`).
     - `ls -la /tmp/tloom_kh` → отсутствует (exit 2).
     - `gh secret list -R igor-526/PresentationMaster` (exit 0): ровно 6 ожидаемых секретов (`DEPLOY_PATH`, `SSH_HOST`, `SSH_KNOWN_HOSTS`, `SSH_PORT`, `SSH_PRIVATE_KEY`, `SSH_USER`).
  6. **`/srv/PresentationMaster` и GitHub Actions workflow**:
     - `git -C /srv/PresentationMaster status -s` (exit 0): пуст; `remote -v`: SSH (`git@github.com:igor-526/PresentationMaster.git`).
     - `git -C /srv/PresentationMaster log -n 4 --stat` (exit 0): ровно 3 коммита поверх `21a0004` (`130c2f3` workflow, `0aa88eb` тестовый `output/test_ci_sync/index.html`, `ef8b7df` revert). `output/test_ci_sync` отсутствует.
     - Полное чтение `.github/workflows/deploy-projects.yml` (80 строк) и `python3 -c "import yaml; yaml.safe_load(...)"` (exit 0, `YAML_OK`): соответствие `design.md` и `specs/projects-cicd/spec.md` (`push` на `main`, `workflow_dispatch`, `permissions: {}`, `concurrency: deploy-projects-main` с `cancel-in-progress: false`, `timeout-minutes: 5`, чистый `openssh-client`, временные файлы в `$RUNNER_TEMP` с `install -m 600` и `trap 'rm -f ...' EXIT`, `StrictHostKeyChecking=yes`, нет `ssh -v`, нет `--autostash`, проверка чистоты `git status --porcelain`, `git pull --rebase origin main`, экранирование `DEPLOY_PATH` через `printf '%q'` и передача в `bash -s --`, без хардкода IP/порта/пользователя/пути).
     - `gh run list -R igor-526/PresentationMaster -L 5` (exit 0): `50262250371` (`130c2f3`), `50262384457` (`0aa88eb`), `50262519964` (`ef8b7df`) — все `event=push`, `status=completed`, `conclusion=success`.
  7. **Удалённый сервер (строго read-only SSH)**:
     - `/home/presupdate/.ssh/authorized_keys` (exit 0): `600 presupdate:presupdate`, `2` строки; `ssh-keygen -lf` подтвердил старый `SHA256:V9sLNsbtS+FOhX2RC7VTlDmjsPUSUScSsq1Njom6xVc` и новый `SHA256:1e9RO74iPXCaXzv3w+lp1YYvg/5asRxK3DlqG2lljNk` с префиксом `no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty`.
     - `ssh -i ~/.ssh/gha_presupdate_ed25519 -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=5 tloom_presupdate 'id'` → exit 0 (`uid=1002(presupdate) ... 1004(projects)`).
     - Для всех трёх (`tloom_teachloom`, `tloom_presupdate`, `tloom_loomupdate`): `id` включает `1004(projects)`; права `~/.ssh` (`700`), `config` (`600`), `github_ed25519` (`600`), `github_ed25519.pub` (`644`), `known_hosts` (`600`), владелец `<user>:<user>`; отпечаток `github_ed25519.pub` у всех трёх `SHA256:T5sdEEZPZXeG87qRrmla/54LgNogIee6rgq2Ow3HfcQ`; `ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=5 git@github.com` → exit 1 (`Hi igor-526! You've successfully authenticated, but GitHub does not provide shell access.`); `git -C /var/projects/eashesterikova status --short` → exit 0 (чисто), `pull.rebase=true`, `HEAD=ef8b7df7ed8adec33bad1c3da0fb7c93e43d8b14` (совпадает с `/srv/PresentationMaster`), `output/test_ci_sync` отсутствует (`TEST_DIR=ABSENT`).
     - `stat` и права (exit 0): `/var/projects` и `/var/projects/eashesterikova` → `2775 teachloom:projects`; `.github` и `.github/workflows` → `2775 presupdate:projects`; `deploy-projects.yml` → `664 presupdate:projects`. `core.sharedRepository=group`, локальный `pull.rebase=true`.
     - `/etc/gitconfig` (`644 root:root`): `pull.rebase = true` и точечный `safe.directory = /var/projects/eashesterikova` (без `*`).
     - `/tmp/tloom_root_*` на сервере отсутствуют (`No such file or directory`).
     - `git -C /var/projects/eashesterikova diff --summary` (exit 0): пуст (ложного `filemode`-diff нет); в `output/` нарушений `o+r` — `0`, `o+rx` на каталогах — `0`; во всём `/var/projects/eashesterikova` каталогов без `setgid` — `0`, объектов не в группе `projects` — `0`, файлов (вне `.git/objects/*`) без `g+rw` — `0`; биты исполнения сохранены (выборочно `775` на `.agents/skills/lesson/SKILL.md`, `AGENTS.md`, `output/index.html`).
- **Дефекты**: нет.
- **Минорные наблюдения (не блокируют PASS)**:
  - В `/srv/TeachLoom` после окончания работы `backend` появился внешний untracked файл `docs/tasks/004_frontend.md` (`mtime 12:08:05 +0300`); он не затрагивался.
  - В `openspec/changes/003-infrastructure-and-projects-cicd/proposal.md` (`Modified Capabilities`) осталась формулировка об отсутствии main specs в `openspec/specs/` — она соответствовала состоянию до внешнего коммита `233fc4d` (`openspec/specs/projects-read/spec.md`), на задачу `003` не влияет.
  - Принятый пользователем риск: личный ключ `github_ed25519` (`igor-526`) скопирован `presupdate` и `loomupdate` (риск и рекомендация перейти на отдельные read-only Deploy Keys зафиксированы в `.infra/docs/users-and-access.md`).
- **Статус жизненного цикла**: синхронизация main specs, архивация change, коммиты, теги, создание веток, релиз и закрытие задачи **не выполнялись**.
