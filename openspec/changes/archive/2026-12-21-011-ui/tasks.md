# Tasks

Исполнитель — роль backend с write scope из брифа `docs/briefs/011_ui.md`
(секция `## Planner`). Команды `npm run …` выполняются из `services/frontend`.
Перед началом зафиксировать HEAD, `git status --porcelain=v1 -uall` и sha256
`Makefile`, `services/backend/Makefile`, `docs/branding/logo_full.svg`
(`959b6d1f4a45f2f084f8308319b8a9138175f0c91340c1e5c0374bf07992ef1b`),
`docs/tasks/011_ui.md`.

## 1. Ассеты брендинга и фавикон

- [x] 1.1 Создать `docs/branding/logo_mark.svg` по design D1 (5 градиентов и группа знака из `logo_full.svg` без изменения координат, без путей `#191746`/`#592bb5`, квадратный `viewBox`, ориентир `109 103 531 531`); проверить: `grep -c '#191746\|#592bb5' docs/branding/logo_mark.svg` → `0`, `grep -c '<linearGradient' …` → `5`, растеризация (например `rsvg-convert -w 256` или браузер) показывает целый знак без обрезки и без текста.
- [x] 1.2 Скопировать `docs/branding/logo_full.svg` → `services/frontend/public/brand/logo_full.svg` и `docs/branding/logo_mark.svg` → `services/frontend/src/app/icon.svg`; проверить: `sha256sum` пар совпадают, sha256 `docs/branding/logo_full.svg` равен исходному, `public/.gitkeep` сохранён.
- [x] 1.3 Удалить `services/frontend/src/app/favicon.ico`; `metadata.icons` в `layout.tsx` не добавлять, nginx/compose/Dockerfile не трогать; проверить: `test ! -e services/frontend/src/app/favicon.ico`, `git diff --stat` не содержит nginx/compose/Dockerfile.
- [x] 1.4 Добавить `services/frontend/src/app/brandAssets.test.ts` по design D6 (наличие и SVG-формат `icon.svg` и `public/brand/logo_full.svg`, квадратный `viewBox` и отсутствие путей надписи у `icon.svg`, 5 градиентов, отсутствие `favicon.ico`); проверить: `npm test -- src/app/brandAssets.test.ts` → exit 0.

## 2. Верхнее меню вместо бокового

- [x] 2.1 Переписать `src/app/MainScreenLayout.tsx` по design D3/D4: `Layout` + `Layout.Header` (`<h1>` с `Link href="/"` и `next/image` `/brand/logo_full.svg`, `alt="TeachLoom"`, высота 32 px), `nav aria-label="Главное меню"` с `Menu mode="horizontal"` `disabledOverflow` и пунктом «Проекты», слот действий последним; `Layout.Content` рабочей зоны; удалить `Sider`, состояние сворачивания и кнопку; API `{ children, actions }` и `data-testid` `main-screen`, `main-screen-top`, `main-screen-actions-slot`, `main-screen-table-zone` сохранить; проверить: `rg -n "Sider|sider|collapsed|MenuFold|MenuUnfold" services/frontend/src` → нет совпадений.
- [x] 2.2 Обновить `src/app/main-screen-layout.css` по design D3 (светлый фон шапки 56 px, flex-порядок логотип → меню → слот справа, рабочая зона `flex: 1; min-height: 0; overflow: hidden`, удалить классы sider/body/title/menu); проверить: `rg -n "sider|main-screen__body|main-screen__title" services/frontend/src` → нет совпадений.
- [x] 2.3 Переписать `src/app/MainScreenLayout.test.tsx` по design D6 (логотип в heading «TeachLoom», ссылка на `/`, горизонтальное меню с выбранным «Проекты», порядок элементов шапки, отсутствие sider/toggle, сохранение узла heading при `rerender`, overflow, слот `actions`/`aria-hidden`); проверить: `npm test -- src/app/MainScreenLayout.test.tsx` → exit 0.
- [x] 2.4 Убедиться, что выход не изменён (`AuthGate`, `LogoutButton`, `useAuth`, `services/auth.ts` без правок) и связанные тесты проходят; проверить: `git diff --stat -- services/frontend/src/features/auth` пуст, `npm test -- src/features/auth src/app/page.test.tsx` → exit 0.
- [x] 2.5 Обновить `e2e/smoke.spec.ts` по design D6 (верхнее меню вместо sider, логотип загружен, «Выйти» правее навигации у правого края при включённой защите, `link[rel="icon"]` → `/icon.svg`, `200` и `image/svg+xml`); проверить: `npm run lint` и `npm run typecheck` проходят для спеки, прогон — в 4.3.
- [x] 2.6 Обновить документацию группы: `docs/instructions/frontend.md` (кнопка выхода в правом конце верхнего меню; раздел «Верхнее меню и брендинг (`011_ui`)» с ассетами, фавиконом через `src/app/icon.svg` и правилом синхронизации копий с `docs/branding/`), `.agents/skills/frontend/SKILL.md` раздел «Layout главного экрана» (верхнее меню без бокового, фавикон не через nginx), `README.md` — только при необходимости ссылки; проверить: `rg -n "боков|сворачива|Sider" docs/instructions/frontend.md .agents/skills/frontend/SKILL.md` не описывает текущее боковое меню, ссылки в изменённых файлах ведут на существующие файлы.

## 3. CHANGELOG

- [x] 3.1 Добавить запись под `## Не выпущено` в `docs/CHANGELOG.md` (краткий знак `docs/branding/logo_mark.svg`, фавикон средствами Next.js, верхнее меню вместо бокового, кнопка выхода справа); без bump версии, коммита и тега; проверить: `git diff docs/CHANGELOG.md` содержит изменения только в секции «Не выпущено», `package.json` `version` не изменён.

## 4. Интеграционная проверка

- [x] 4.1 Выполнить из `services/frontend`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`; все exit 0, `next build` без предупреждений о `next/image`/metadata и с маршрутом `/icon.svg` в выводе; команды и exit code записать в секцию `## Backend` брифа.
- [x] 4.2 Пересобрать и перезапустить контейнер frontend: `make fe-build && make fe`, `docker compose -f .docker-compose/docker-compose.frontend.yml -p teachloom-frontend port frontend-service 3400`; проверить: `curl -s http://127.0.0.1:3400/ | grep -o '<link[^>]*rel="icon"[^>]*'` содержит `/icon.svg`, `curl -sI http://127.0.0.1:3400/icon.svg` и `/brand/logo_full.svg` → `200`, `content-type: image/svg+xml`; HTML не ссылается на `favicon.ico`; вручную: шапка «логотип → Проекты → … → Выйти», бокового меню нет, фавикон во вкладке — краткий знак; exit code записать в brief.
- [x] 4.3 Прогнать Playwright против пересобранного контейнера: `npm run test:e2e` (при включённой защите живого backend — с `PLAYWRIGHT_TEACHER_PASSWORD`, только репортер из конфигурации); exit 0. Если окружение не позволяет (нет backend/Chromium/системных библиотек) — записать в brief точную причину и вывод, не объявляя прогон успешным.
- [x] 4.4 Проверить сохранность baseline: sha256 `Makefile`, `services/backend/Makefile`, `docs/branding/logo_full.svg`, `docs/tasks/011_ui.md` совпадают с зафиксированными; `git status --porcelain=v1 -uall` содержит только файлы из write scope; архивации, sync main specs, коммита и тега нет; итог и handoff в quality_gate записать в `## Backend` брифа.

## Workflow follow-up

- Архивация change и sync main specs (включая обновление `## Purpose` у `frontend-navigation`) — только по отдельной прямой команде пользователя после PASS.
