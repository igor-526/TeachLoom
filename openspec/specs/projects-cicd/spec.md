# projects-cicd Specification

## Purpose

Определяет автоматическую доставку обновлений презентаций из репозитория `igor-526/PresentationMaster` на удалённый сервер, совместный доступ пользователей к `/var/projects/<user>` и требования безопасности SSH/CI.

## Requirements

### Requirement: Автоматическая синхронизация по push в main

При `push` в ветку `main` репозитория `igor-526/PresentationMaster` GitHub Actions MUST подключаться к серверу по SSH от пользователя `presupdate` без root-прав и выполнять `git pull --rebase origin main` в каталоге установки `/var/projects/eashesterikova`.

#### Scenario: Новый коммит в main
- **WHEN** в ветку `main` отправлен коммит с новым или изменённым файлом презентации
- **THEN** запускается workflow, завершается успешно, а `HEAD` и содержимое `/var/projects/eashesterikova` на сервере совпадают с `origin/main`

#### Scenario: Параллельные push-события
- **WHEN** два `push` в `main` происходят подряд до завершения первого запуска workflow
- **THEN** второй запуск ожидает завершения первого без принудительной отмены (`cancel-in-progress: false`), исключая повреждение `.git`

#### Scenario: Незакоммиченные изменения на сервере
- **WHEN** в рабочей копии `/var/projects/eashesterikova` присутствуют локальные незакоммиченные изменения
- **THEN** workflow прерывает выполнение с ненулевым кодом ошибки до `git pull`, не перезаписывая локальные файлы

### Requirement: Проверка подлинности хоста и изоляция секретов CI

Workflow MUST использовать только секреты GitHub для параметров SSH-подключения и пути деплоя, проверять ключ хоста сервера через `SSH_KNOWN_HOSTS` со строгой верификацией (`StrictHostKeyChecking=yes`) и не публиковать чувствительные данные в логах или файле workflow.

#### Scenario: Строгая проверка host key
- **WHEN** workflow устанавливает SSH-соединение с сервером
- **THEN** используется заранее заданный `SSH_KNOWN_HOSTS`, а при несовпадении ключа хоста соединение завершается ошибкой

#### Scenario: Отсутствие утечек в публичном репозитории
- **WHEN** проверяется файл workflow и вывод завершённого запуска в публичном репозитории `igor-526/PresentationMaster`
- **THEN** в них отсутствуют приватный ключ, IP-адрес, нестандартный порт, имя пользователя и путь установки сервера

### Requirement: Разделение SSH-ключей и доступ к GitHub на сервере

SSH-ключ для входа GitHub Actions на сервер под `presupdate` MUST быть отдельной парой `ed25519`, не совпадающей с ключом доступа к GitHub и локальным ключом оператора. Пользователи `teachloom`, `presupdate` и `loomupdate` SHALL иметь неинтерактивную аутентификацию к `github.com` и запись `github.com` в `known_hosts` с правами `0600` на приватный ключ и `~/.ssh/config`.

#### Scenario: Доступ сервисных пользователей к GitHub
- **WHEN** выполняется неинтерактивная проверка `ssh -T -o BatchMode=yes git@github.com` от `teachloom`, `presupdate` и `loomupdate`
- **THEN** соединение проходит проверку `known_hosts` и аутентифицируется на GitHub без интерактивного ввода

#### Scenario: Добавление ключа GitHub Actions
- **WHEN** публичный ключ GitHub Actions добавлен в `/home/presupdate/.ssh/authorized_keys`
- **THEN** ранее добавленный ключ оператора сохраняется, а workflow подключается с новым отдельным ключом

### Requirement: Совместный доступ к каталогам проектов

Каталоги `/var/projects` и `/var/projects/eashesterikova` SHALL принадлежать общей POSIX-группе, включающей `teachloom`, `presupdate` и `loomupdate`, с установленным битом `setgid` на директориях и `core.sharedRepository=group` в git-репозитории, сохраняя бит чтения `o+rX` для read-only монтирования и существующие биты исполнения файлов.

#### Scenario: Новые файлы после git pull от presupdate
- **WHEN** `presupdate` выполняет `git pull` и в репозитории появляются новые каталоги, файлы или git-объекты
- **THEN** они наследуют общую группу и доступны на чтение и запись пользователям `teachloom`, `presupdate` и `loomupdate`

#### Scenario: Задел под будущие установки
- **WHEN** в `/var/projects` создаётся новый подкаталог `/var/projects/<user>`
- **THEN** он автоматически наследует общую группу благодаря `setgid` на `/var/projects`

#### Scenario: Сохранность режимов файлов
- **WHEN** применяются права доступа к `/var/projects/eashesterikova`
- **THEN** `git status` не показывает ложных изменений `filemode`

### Requirement: Политика git rebase и safe.directory

Для `/var/projects/eashesterikova` и конфигурации сервера MUST быть настроена стратегия `pull.rebase = true`, а путь `/var/projects/eashesterikova` SHALL быть добавлен в `safe.directory` (без использования глобальной маски `*`) для исключения ошибки `dubious ownership` у `teachloom`, `presupdate` и `loomupdate`.

#### Scenario: Проверка статуса от другого пользователя
- **WHEN** `presupdate` или `loomupdate` запускает `git status` в `/var/projects/eashesterikova`
- **THEN** команда завершается с кодом 0 без ошибки `detected dubious ownership`

#### Scenario: Активная стратегия rebase
- **WHEN** проверяется эффективная настройка `git config --get pull.rebase` в `/var/projects/eashesterikova`
- **THEN** возвращается значение `true`

### Requirement: Проверка доставки и откат

После настройки workflow SHALL быть выполнена end-to-end проверка: добавление тестового каталога с единственным файлом `index.html` внутри `output/` коммитом в `main`, подтверждение его появления на сервере, затем удаление отдельным коммитом в `main` и подтверждение удаления на сервере.

#### Scenario: Полный цикл проверки и отката
- **WHEN** тестовый каталог `output/<test_dir>/index.html` (без `meta.json`) отправлен в `main`, а затем удалён отдельным коммитом
- **THEN** оба запуска workflow завершаются успешно, каталог сначала появляется на сервере, а после отката отсутствует и рабочая копия чиста
