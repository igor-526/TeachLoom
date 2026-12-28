# Бриф: 018_mcp_students_and_groups

## Общий контекст — владелец router
- Задача: `docs/tasks/<имя>.md`; OpenSpec: путь активного изменения или исключение из handoff.
- Область, согласованные решения, запреты и критерии приёмки.
- Исходная база: HEAD, `git status --porcelain=v1 -uall`, контрольные суммы
  защищённых файлов; только пути/хеши, никаких секретов или содержимого `.env`.
- Окружение: источник сведений, дата проверки, динамическое обнаружение адресов.
- Статус передачи и текущая роль. «Принято gate» не означает «закрыто/выпущено».

## Правила совместного заполнения
- Секция роли в каждом проходе состоит из **Итог** (до 15 строк, его читает следующая
  роль) и **Журнал**. Команды: «команда → exit code → одна строка результата»,
  длинный вывод — в `docs/briefs/logs/<имя>.log`.
- Замечания gate — отдельный блок «Замечания»: файл / ожидалось / наблюдалось / владелец.
- Общий файл совпадает именем с задачей. Router создаёт заголовки до передачи.
- Каждый агент дополняет только свою секцию узким patch, не переписывает файл.
- Общий контекст изменяет только router; другие роли ссылаются на него и
  записывают новые решения у себя. Чужие результаты/статусы не исправляются молча.
- Работа идёт последовательно по DAG. Конфликты согласует router.
- Каждый проход добавляется с датой и номером, прежние записи сохраняются.
- Не писать «тесты пройдены», если они не запускались; не копировать секреты.

## Handoff
- role — backend → mcp → quality_gate по agents/<роль>.md, последовательно.
- task — docs/tasks/018_mcp_students_and_groups.md, все решения и приёмка 1–3.
- profile — QG-FULL для обоих сервисов.
- openspec — add-mcp-students-and-groups в openspec/changes/add-mcp-students-and-groups/, status 4/4 done, validate --strict exit 0.
- read_scope — задача, Handoff, итоги предыдущих ролей, proposal.md, design.md, tasks.md, specs/{students-backend,mcp-service}/spec.md изменения, одноимённые основные спецификации и teacher-integration-token.
- Backend читает services/backend/src/{api,depends,core,repositories,models} по students, student_groups, integrations и auth, соответствующие tests, OpenAPI, настройки сборки и smoke.
- MCP читает services/mcp-service/**, HTTP-контракт backend, Compose MCP, docs/instructions/mcp.md, .agents/skills/mcp-smoke/**. Gate читает оба scope и diff. Всем доступны профильные инструкции и команды.
- write_scope backend — services/backend/**, docs/CHANGELOG.md под «Не выпущено», ## Backend и только отметки раздела 1 tasks.md.
- write_scope mcp — services/mcp-service/**, docs/instructions/mcp.md, .agents/skills/mcp-smoke/** с адаптером, ## MCP и только отметки разделов 2–3 tasks.md.
- write_scope quality_gate — только ## Quality_gate.
- skip — frontend, архивы, посторонние ресурсы. Makefile и основные спецификации без правок, секреты не выводить.
- acceptance — реальный клиент различает двух однофамильцев по UUID, создаёт две группы, точечная правка сохраняет комментарий, обе связи и второго ученика.
- Проверить замену и очистку [] с обеих сторон, отдельное исключение, переименование, мягкие удаления и «Без группы» обычным API.
- Неверный токен, конфликт имени, изменение псевдогруппы и удалённый UUID отклоняются без частичной записи. Проверить аннотации, ошибки и маскирование.
- verify — backend make format, make lint, make test (≥90%), uv run basedpyright, OpenAPI, make be-build, make be, /health и полный smoke. Передать HTTP-контракт, Docker-адрес и статус миграций.
- MCP из services/mcp-service выполняет uv run ruff format --check ., uv run ruff check ., uv run basedpyright, uv run pytest, пересборку по инструкции, оба /health и mcp-smoke.
- Gate независимо повторяет профиль по checklist-backend.md, проверки MCP, OpenSpec, diff, smoke и сохранность baseline.
- baseline — HEAD f83329e9, до создания brief дерево чистое по router, при входе planner только новый brief. Хеши см. в общем контексте router.

## Router
### Проход 1 — <дата>
- Маршрут: router → planner → исполнители по handoff → quality_gate.
- Назначенные области записи; проверка readiness; передача и следующий ответственный.

## Planner
### Проход 1 — 2026-12-28
**Итог**

Изменение add-mcp-students-and-groups готово к реализации по QG-FULL. Сначала backend, затем MCP. Сохранить полную замену UI, пропущенные значения интеграционных запросов и блокировку до чтения. Миграции не планируются.

**Журнал**

- Сверены students-backend, mcp-service, teacher-integration-token, StudentService, StudentGroupService, схемы, роутер integrations и whoami. Уточнения задачи не потребовались.
- `openspec new change add-mcp-students-and-groups` → 0 → создано изменение spec-driven.
- `openspec validate add-mcp-students-and-groups --type change --strict --no-interactive` → 1 → длинное требование разделено.
- `openspec status --change add-mcp-students-and-groups --json` → 0 → четыре done.
- `openspec validate add-mcp-students-and-groups --type change --strict --no-interactive` → 0 → изменение валидно.

## Backend
### Проход 1 — 2026-12-28
**Итог**

- Все операции под `/api/integrations` требуют `X-Integration-Token`. В Docker backend доступен по `http://backend-service:8000` в `teachloom_network`. С хоста обнаружен порт `8400`.
- `GET /students` принимает `search` и возвращает массив карточек `{id,last_name,first_name,middle_name,comment}`. `GET /students/tree` принимает `search` и возвращает массив секций `{group_id,name,students}`. У «Без группы» `group_id: null`. `GET /student-groups` принимает `search` и возвращает массив `{id,name,comment}`.
- `POST /students`, `GET/POST /students/{student_id}` возвращают карточку с `group_ids`. Для создания требуется `first_name`. `POST /student-groups`, `GET/POST /student-groups/{group_id}` возвращают карточку с `student_ids`. Для создания требуется `name`.
- `POST` по UUID принимает любые переданные поля запроса создания. Пропуск сохраняет значения, пустая строка очищает необязательный текст, `[]` снимает все связи карточки. `POST/DELETE /student-groups/{group_id}/members/{student_id}` возвращает карточку группы с `student_ids`.
- `DELETE` карточки ученика или группы возвращает `{"status":"ok"}`. Успех всех операций — 200. Ошибки 400/401/404/500 возвращают `{"detail":"…"}`. PostgreSQL на `20261225_0010 (head)`, новых миграций нет.
- Проверки backend завершены. 735 тестов, покрытие 99,11%. Живой smoke подтвердил обе стороны замены состава, одиночное членство, сохранение полей, мягкие удаления и отклонение ошибочных операций.

**Журнал**

- `make format`, `make lint`, `make test`, `uv run basedpyright` из `services/backend` → 0. Первый прогон тестов обнаружил устаревший список операций с 401 в общем OpenAPI-тесте, после обновления списка весь набор зелёный. Типизация: 0 ошибок, предупреждений и примечаний.
- `make be-build`, `make be` → 0. Контейнер пересоздан. `alembic -c alembic.ini current --check-heads` → 0, `20261225_0010 (head)`.
- 2026-12-28, 09:22 MSK. Адрес хоста определён через `docker compose port backend-service 8000`. `/health` → 200, неизвестный путь → 404, `PUT /health` → 400. Живой OpenAPI содержит 13 новых операций, 422 отсутствует.
- Консольный HTTP smoke в backend-контейнере → 0. Два однофамильца и две группы различаются по UUID. Через обычный API проверены точечная правка с сохранением комментария и обеих связей, двусторонняя замена и очистка, отдельное исключение, переименование, мягкое удаление и «Без группы». В смешанной замене с удалённым UUID ответ 400 сохранил имя и состав. Конфликт имени и псевдогруппа → 400, неверный токен с cookie → 401, удалённая карточка → 404. Тестовые записи мягко удалены, тестовый интеграционный токен отозван.
- Для обычного HTTP API тестовая сессия выпущена штатным подписчиком внутри существующего контейнера. Сессия и интеграционный токен оставались в памяти процесса. Наблюдение реального MCP-клиента входит в следующий проход.
- `git diff --check` → 0. SHA256 обоих Makefile совпадают с исходными.

## MCP
### Проход 1 — 2026-12-28
**Итог**

- Опубликованы 13 инструментов учеников и групп и прежний `whoami`. Правки передают только указанные ключи `payload`, включая явные пустые списки. Инструменты чтения имеют `readOnlyHint`, удаление карточек и исключение участника имеют `destructiveHint` и требование явной просьбы.
- Выполнены пункты 2.1–2.3 и 3.1 OpenSpec. Инструкция и оба входа в skill mcp-smoke обновлены.
- Ruff, basedpyright и 42 теста прошли. Покрытие MCP 99,75%.
- Оба сервиса пересобраны, оба `/health` вернули 200. Официальный клиент подтвердил приёмку 1–3 с повторным чтением обычным API. Тестовые карточки мягко удалены, тестовый токен отозван.

**Журнал**

- В `services/mcp-service` команды `uv run ruff format --check .`, `uv run ruff check .`, `uv run basedpyright`, `uv run pytest` → 0. Типизация без замечаний. Тесты проверили точные HTTP-запросы всех инструментов, UUID, пропуск и `[]`, ошибки, маскирование и один запрос при таймауте записи.
- `make be-build`, `make be`, `docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build --wait` → 0. Порты определены через Compose, backend 8400 и MCP 8411.
- `uv run --project services/mcp-service .agents/skills/mcp-smoke/scripts/mcp_call.py --api-url http://127.0.0.1:8400 --mcp-url http://127.0.0.1:8411` → 0. Сверены `tools/list`, аннотации, выбор однофамильца, сохранность полей и связей, двусторонняя замена и очистка, точечное исключение, переименование, «Без группы» и мягкое удаление. Удалённый UUID, конфликт имени, псевдогруппа и неверный токен отклонены без записи.
- В том же прогоне прошли Bearer и подключение по ссылке, ротация и отзыв. В журналах обоих контейнеров не обнаружены использованные токены и значения cookie, MCP записал путь `/t/***/mcp`.
- `git diff --check` → 0. SHA256 обоих Makefile совпадают с исходными, файлы основных спецификаций сохранены.

## Quality_gate
### Проход 1 — 2026-12-28
**Итог**

PASS по QG-FULL. Независимый прогон официальным MCP-клиентом подтвердил приёмку 1–3 с повторным чтением через обычный API. Проверены двусторонняя замена и очистка связей, сохранность карточек при частичной правке и отказе, мягкие удаления, ротация, отзыв и журналы.

**Журнал независимых проверок**

- `openspec status --change add-mcp-students-and-groups --json` → 0 → четыре артефакта `done`. `openspec validate add-mcp-students-and-groups --type change --strict --no-interactive` → 0 → изменение валидно. Дельты и задачи сверены с diff.
- `git diff --check` → 0. Основные спецификации и архив совпадают с HEAD `f83329e9`. SHA256 обоих Makefile совпадают с версиями из HEAD. Сверены слои backend и MCP, документация и «Не выпущено».
- Backend `make format`, `make lint`, `make test`, `uv run basedpyright` → 0 → 735 тестов, покрытие 99,11%, типизация без замечаний.
- MCP `uv run ruff format --check .`, `uv run ruff check .`, `uv run basedpyright`, `uv run pytest` → 0 → 42 теста, покрытие 99,75%, типизация без замечаний. В наборе проверены события и span Sentry.
- `make be-build`, `make be`, `docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build --wait` → 0 → оба сервиса пересобраны. Порты получены через Compose. Оба `GET /health` → 200, неизвестный путь → 404, `PUT /health` → 400. Alembic `current --check-heads` → 0 → `20261225_0010 (head)`.
- Живой `GET /openapi.json` → 200 → 13 операций с 401 и без 422. 26 проб этих операций без токена и с неверным токеном → 401 со строковым `detail` без токена в ответе.
- `mcp_call.py`, сценарий `lifecycle` → 0 → приёмка 1–3, Bearer и URL, маскирование пути и отсутствие использованных токенов и cookie в журналах обоих сервисов. Для прогона без пароля использована краткоживущая тестовая сессия, выпущенная штатной фабрикой backend в контейнере. Cookie оставалась в памяти. Удаление тестовых карточек и отзыв токена проверены сценарием.
- Sync, архивирование, коммит и выпуск не выполнялись.

## Router
### Завершение — 2026-12-28
- По поручению пользователя после PASS: openspec archive (sync 5 добавленных требований в mcp-service и students-backend) → exit 0; openspec validate --specs --strict → 32 passed.
- Изменение архивировано как 2026-12-28-add-mcp-students-and-groups. Выпуск, tag и push не выполнялись; changelog остаётся в «Не выпущено».
