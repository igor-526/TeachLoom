# 021. Упрощение настроек MCP

## Router

### Итог

- Baseline HEAD `2f61185f6f1114436d5173d3e64088f9a9a8d68e`. Исходный статус содержит только untracked `docs/tasks/021_mcp_settings_simplification.md`.
- Делегирование через дочерние треды BB в текущем окружении по запросу пользователя.

### Журнал

## Handoff

- role: backend с областью записи frontend, затем quality_gate.
- task: реализовать режим `NEXT_PUBLIC_MCP_BASE_URL=auto` и однократный показ готовой ссылки в карточке MCP на `/settings`.
- profile: QG-LITE. Изменение ограничено конфигурацией и карточкой frontend, поэтому применяются проверки frontend, пересборка и целевой браузерный smoke.
- openspec: `simplify-mcp-settings` (`openspec/changes/simplify-mcp-settings/`), `spec-driven`. `proposal`, `design`, `specs`, `tasks` — `done`. Strict validate → exit 0.
- write_scope: `services/frontend/src/lib/config.ts` и `src/lib/config.test.ts` под тем же корнем frontend, `services/frontend/src/features/settings/ui/McpSettings{,.test}.tsx`, `services/frontend/src/features/settings/hooks/useIntegrationToken.ts` при необходимости, `services/frontend/e2e/settings.spec.ts`.
  Документация — раздел «Интеграция MCP в настройках» в `docs/instructions/frontend.md` и «Не выпущено» в `docs/CHANGELOG.md`. В `openspec/changes/simplify-mcp-settings/tasks.md` разрешены отметки выполненных пунктов. В этом brief — секция Backend после её открытия router.
- read_scope: задача `docs/tasks/021_mcp_settings_simplification.md`, `proposal.md`, `design.md`, `tasks.md` и обе дельты `specs/**/spec.md` из активного изменения, соответствующие базовые спецификации `frontend-shell` и `mcp-settings-ui`.
  Файлы из write scope, `SettingsScreen.tsx`, `services/integrationToken.ts` в фиче settings, `services/frontend/src/ui/IconButton.tsx`, `services/frontend/{Dockerfile,package.json,playwright.config.ts,scripts/test-e2e.sh,e2e/support/fixtures.ts}`, frontend Compose, frontend/versioning skills, разделы о запуске и MCP в инструкции frontend, профиль QG-LITE и frontend-раздел checks.
- skip: архив OpenSpec, исходники backend и MCP, миграции, инфраструктура домена и деплой.
- acceptance:
  - MCP `auto` выводит `https://mcp.teachloom.devil-on-the-wheel.ru` из адреса frontend, сохраняет существующий префикс `mcp.` и применяет ограничения API `auto`. Явный URL нормализуется и имеет приоритет. Отсутствующее или пустое значение использует origin API либо `http://127.0.0.1:8411` для локального API.
  - В успешно загруженной карточке до выпуска и после отзыва только заголовок и «Создать токен». После скрытия, перезагрузки и возврата с действующим токеном видны дата и действия. Нет шаблонов, масок, отдельного токена или инструкций о транспорте и заголовке.
  - После каждого успешного выпуска и перевыпуска виден ровно один полный URL. Кнопка-иконка «Скопировать ссылку» расположена справа, доступна с клавиатуры и копирует весь URL. После скрытия кнопка исчезает. Секрет очищается при уходе и размонтировании.
  - При отмене перевыпуска и отзыва запрос записи отсутствует. При подтверждении вызываются соответствующие POST и DELETE. Загрузка, ошибки и повтор запроса одного раздела независимы от другого.
- verify:
  - Из `services/frontend` выполнить `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Проверить сценарии в `src/lib/config.test.ts`, `McpSettings.test.tsx` и `e2e/settings.spec.ts`.
  - Из корня выполнить `make fe-build && make fe`, определить реальные адреса через Compose, проверить backend `GET /health` и доступность frontend. Выполнить `npm run test:e2e -- e2e/settings.spec.ts` из frontend по адресам тестовой среды. Использовать подмену токенного API и синтетические токены, проверить карточку в запущенном UI.
  - Повторить `openspec status --change simplify-mcp-settings --json` и `openspec validate simplify-mcp-settings --type change --strict --no-interactive`, сверить diff с областью записи. Записать команды, результаты и адрес frontend для gate в секции Backend.
- baseline: HEAD `2f61185f6f1114436d5173d3e64088f9a9a8d68e`. При входе planner untracked задача и brief. Защитить `docs/tasks/021_mcp_settings_simplification.md` (SHA-256 `279d020119362f66936f9d97a4fc3e6972887d03908131e1e41865fabbb81e30`), основные спецификации, исходные чужие правки и оба Makefile.

## Planner

### Проход 1 — 2026-12-29

#### Итог

- Подготовлено изменение `simplify-mcp-settings`. Дельта `frontend-shell` добавляет правила выбора адреса, дельта `mcp-settings-ui` описывает состояния карточки и копирование.
- Четыре артефакта готовы, строгая валидация успешна. Handoff адресован backend с областью записи frontend, далее quality_gate с профилем QG-LITE.

#### Журнал

- Сверены спецификации, конфигурация, компоненты настроек, хук токена, имеющиеся unit и E2E. Dockerfile и Compose уже передают `NEXT_PUBLIC_MCP_BASE_URL` при сборке.
- `openspec status --change simplify-mcp-settings --json` → 0 → `proposal`, `specs`, `design`, `tasks` имеют статус `done`.
- `openspec validate simplify-mcp-settings --type change --strict --no-interactive` → 0 → изменение валидно.

## Backend

### Проход 1 — 2026-12-29

#### Итог

- Реализован `NEXT_PUBLIC_MCP_BASE_URL=auto` с общей проверкой адреса браузера для API и MCP. Проверены приоритет явного URL и обе ветки выбора по адресу API при пустом значении.
- Карточка показывает один полный URL с иконкой копирования справа при каждом выпуске. Проверены очистка при скрытии, навигации, размонтировании и перезагрузке, подтверждения записи и независимые состояния разделов. Использован действующий жизненный цикл секрета в `useIntegrationToken`.
- QG-LITE исполнителя пройден. Frontend `http://127.0.0.1:3400/settings`, backend `http://127.0.0.1:8400/health`. E2E подменяет токенный API синтетическими ответами.
- OpenSpec apply показывает `all_done`, выполнены 6 из 6 пунктов. Обновлены инструкция frontend и «Не выпущено».

#### Журнал

- `npm test -- src/lib/config.test.ts` → 0 → 29 тестов прошли.
- `npm test -- src/features/settings/ui/McpSettings.test.tsx` → 0 → 8 тестов прошли.
- `npm run lint` → 0 → ошибок нет.
- `npm run typecheck` → 0 → ошибок нет.
- `npm test` → 0 → 401 тест в 52 файлах.
- `npm run build` → 0 → production-сборка содержит маршрут `/settings`.
- `make fe-build && make fe` → 0 → образ собран, frontend-контейнер пересоздан и запущен.
- `docker compose ... port frontend-service 3400` и `docker compose ... port backend-service 8000` → 0 → опубликованы порты 3400 и 8400 соответственно.
- `GET http://127.0.0.1:8400/health` → HTTP 200, `{"status":"ok"}`. `GET http://127.0.0.1:3400/settings` → HTTP 200.
- `npm run test:e2e -- e2e/settings.spec.ts` → 0 → 1 сценарий Chromium на адресах Compose. Для обеих выдач проверены геометрия кнопки, переход к ней клавишей Tab, активация Enter и Space и точное содержимое буфера.
- В Chromium отдельно визуально сверены снимки карточки до выпуска, после выпуска и после скрытия. При ширине окна 1280 и 400 px ссылка переносится и иконка остаётся справа.
- `openspec status --change simplify-mcp-settings --json` → 0 → четыре артефакта `done`. `openspec validate simplify-mcp-settings --type change --strict --no-interactive` → 0 → изменение валидно.
- `git diff --check` → 0 → область правок сверена. HEAD, SHA-256 задачи 021, обоих Makefile и базовых спецификаций совпали с исходными. Исходные untracked пути сохранены.

## Quality_gate

### Проход 1 — 2026-12-29

#### Итог

- **PASS, QG-LITE.** Сверены задача 021, handoff, дельты OpenSpec и diff. Все 6 пунктов изменения отмечены выполненными.
- Проверены MCP `auto` с ограничениями API `auto`, нормализация явного URL, выбор локальной базы и origin API при пустой переменной.
- Chromium подтвердил для выпуска и перевыпуска один полный URL, иконку справа, переход клавишей Tab и точное содержимое буфера при активации Enter и Space соответственно. Проверены пустая карточка до выпуска и после отзыва, состояние действующего токена, скрытие, перезагрузка, уход и возврат, отмена и подтверждение обеих операций. Шаблоны, маски и инструкции в карточке отсутствуют.
- Unit-тесты подтвердили очистку на `pagehide` и при размонтировании, независимость загрузки и ошибок разделов и повтор только запроса раздела с ошибкой.
- Браузерная проверка использовала синтетические токены. Контракты backend и MCP за пределами приёмки.

#### Журнал

- `openspec status --change simplify-mcp-settings --json` → 0 → четыре артефакта `done`.
- `openspec validate simplify-mcp-settings --type change --strict --no-interactive` → 0 → изменение валидно.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` → 0 для каждой команды → 401 тест в 52 файлах, маршрут `/settings` в production-сборке.
- `make fe-build && make fe` → 0 → образ пересобран, контейнер frontend запущен.
- `docker compose port` для frontend и backend → 0 → опубликованы порты 3400 и 8400. После пересборки `GET http://127.0.0.1:3400/settings` → HTTP 200, `GET http://127.0.0.1:8400/health` → HTTP 200 с `{"status":"ok"}`.
- `npm run test:e2e -- e2e/settings.spec.ts` с адресами Compose → 0 → 1 сценарий Chromium пройден.
- `git diff --check` → 0 → HEAD совпадает с baseline, SHA-256 задачи 021 совпадает с handoff. Основные спецификации и оба Makefile совпадают с HEAD.

## Completion

### Итог

- Дельты `frontend-shell` и `mcp-settings-ui` перенесены в основные спецификации.
- Изменение `simplify-mcp-settings` перенесено в `openspec/changes/archive/2026-12-29-simplify-mcp-settings/`. Запись changelog осталась в «Не выпущено».

### Журнал

- `openspec validate --specs --strict` → 0 до и после архивирования → 33 спецификации прошли проверку.
- `openspec list --json` → 0 → активных изменений нет.
