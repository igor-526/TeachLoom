# Changelog

## Не выпущено

- Реализована система доступов к проектам (презентациям) и сервис `presentations-nginx` (задача `006_projects_access`):
  - **Backend:** добавлен `ProjectAccessSettings` (`PRESENTATIONS_BASE_URL`, `TEACHER_TICKET_TTL_SECONDS`), таблицы `project_accesses` и `teacher_entry_tickets` (миграция `20261218_0002_project_accesses.py`), сущности, протоколы и репозитории; расширен `auth` для stateless JWT `tl_teacher_session` (`token_type="presentations_teacher"`, TTL `REFRESH_TOKEN_EXPIRES_IN_DAYS`); добавлено каноническое поле `presentation_url` в `ProjectCard`; реализованы `ProjectAccessService`, `TeacherEntryService` и маршруты `GET/POST /projects/{project_name}/accesses`, `DELETE /project-accesses/{access_id}`, `GET /project-accesses/verify`, `POST /projects/{project_name}/teacher-entry`, `GET /teacher-entry/exchange` с `Cache-Control: no-store` и OpenAPI без `422`;
  - **Frontend:** добавлены `presentation_url` в `ProjectCardDto`/`ProjectCardSchema`/`KNOWN_PROJECT_KEYS`, типы `src/types/api/projectAccess.ts`, Zod-сервис `projectAccess.ts` (включая копирование в буфер обмена с fallback), хук `useProjectAccesses.ts` с защитой от устаревших ответов, `ShareProjectModal.tsx` (2 шага и 7 ярлыков длительности), `ProjectAccessesDrawer.tsx` (справа 50%, 4 колонки, удаление с подтверждением), обновлены `ProjectsTable.tsx`, `ProjectsScreen.tsx`, unit-тесты и `e2e/smoke.spec.ts`;
  - **Инфраструктура и документация:** добавлен `presentations-nginx` (`nginx:1.27-alpine`) в `.docker-compose/docker-compose.infra.yml`, конфиг `.docker-compose/nginx/presentations.conf` (динамический DNS-резолвер, `auth_request`, блокировка `/`, `/index.html`, `meta.json` и dotfiles), автономная страница отказа `.docker-compose/nginx/401.html` на понятном русском языке, переменные `EXPOSE_PRESENTATIONS_PORT` и `PROJECTS_PATH` в `.docker-compose/.env.example`, инструкция `docs/instructions/presentations-nginx.md` и разделы в `docs/instructions/{backend,frontend}.md`.
- Реализована frontend-часть парольной авторизации преподавателя (задача `005_teacher_access_system`, Этап B):
  - добавлены типы `src/types/api/auth.ts` (`AuthStatusDto`, `AuthActionDto`, `TeacherLoginRequestDto`, `AuthPhase`, `AuthContextValue`), опция `skipAuthRefresh` в `src/types/api/http.ts` и шина `src/lib/authEvents.ts` (`setUnauthorizedHandler`, `notifyUnauthorized`);
  - в `src/api/client.ts` (и `src/api/index.ts`) включены `credentials: "include"`, single-flight `attemptAuthRefresh()` (`POST /auth/refresh`), однократный повтор запроса при `401` (исключая `/auth/{login,refresh,logout,status}` и `skipAuthRefresh: true`), вызов `notifyUnauthorized()` и подавление toast-спама при отказе refresh;
  - создана CSR-фича `src/features/auth/{app,ui,hooks,services}` с Zod-схемами (`AuthStatusSchema`, `AuthActionSchema`), контекстом `AuthProvider`/`useAuth` (начальный `GET /auth/status`, однократный silent refresh, fail-closed при ошибке), экраном входа `LoginScreen` на Ant Design (только поле пароля, без Tailwind) и `AuthGate` (редиректы через `useRouter().replace`, кнопка выхода `IconButton` «Выйти» только при `enabled === true`);
  - добавлен маршрут `/login` (`src/app/login/page.tsx`), опциональный проп `actions` в `src/app/MainScreenLayout.tsx` (внутри `.main-screen__actions-slot`), в `src/app/layout.tsx` оболочка заменена на `<AuthProvider><AuthGate>{children}</AuthGate></AuthProvider>`;
  - добавлены unit-тесты Vitest/RTL, обновлены `e2e/smoke.spec.ts` (адаптация под `GET /auth/status`, сценарии отключённой и включённой защиты) и `docs/instructions/frontend.md`.
- Реализована backend-часть парольной авторизации преподавателя и генератор хеша (задача `005_teacher_access_system`, Этап A):
  - добавлена зависимость `pyjwt>=2.10.1` (`uv.lock`), адаптер `JwtSecurity` (`utils/security.py`, `pbkdf2-sha256` на базе stdlib с совместимостью с `passlib` и `600_000` раундами, stateless JWT `HS256`) и протокол `SecurityProtocol` (`core/protocols/utils/`);
  - добавлен `AuthSettings` в `services/backend/src/settings.py` (`TEACHER_PASSWORD_HASH`, `SECRET_KEY`, `JWT_ALGORITHM`, TTL токенов, `AUTH_COOKIE_SECURE`) с полным отключением защиты при отсутствии/пустом хеше и fail-fast валидацией при включённой защите; в `CORS_ORIGINS` запрещён wildcard `*`, в `CORSMiddleware` включён `allow_credentials=True`;
  - добавлены `UnauthorizedError` (HTTP `401` с `{"detail": "..."}` и `Cache-Control: no-store`), схемы `TeacherLoginRequest`, `AuthStatusResponse`, `AuthActionResponse`, внутренняя проекция `AuthTokenPair` (не экспонируется в OpenAPI), `AuthService`, DI-зависимости (`get_security`, `get_auth_service`, `require_teacher_access`) и маршруты `GET /auth/status`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`;
  - защищены маршруты `GET /projects` и `GET /projects/{project_name}` через `require_teacher_access` с документированием `401` в OpenAPI (без `422`);
  - в корневой `Makefile` добавлена интерактивная `.PHONY`-цель `be-hash-password` (`getpass`, вывод `TEACHER_PASSWORD_HASH='$pbkdf2-sha256$...'` в одинарных кавычках); обновлены `services/backend/.env.example`, `docs/instructions/makefile.md` и `docs/instructions/backend.md`, добавлены изолированные unit/API-тесты.
- Реализован базовый пользовательский интерфейс TeachLoom и экран списка проектов (задача `004_frontend`):
  - в `AppProviders` добавлена локализация Ant Design (`ConfigProvider` с `antd/locale/ru_RU`) поверх `App` с сохранением `NotificationBridge`;
  - в `MainScreenLayout` добавлено левое сворачиваемое главное меню (`Layout.Sider` + `Menu`) с активным по умолчанию пунктом «Проекты», доступной кнопкой сворачивания/разворачивания и сохранением фиксированной верхней шапки «TeachLoom»;
  - добавлен переиспользуемый табличный каркас `TableViewLayout` (`src/ui`) с фиксированной верхней областью действий, заполнением оставшейся высоты экрана, закреплённой шапкой колонок и вертикальной прокруткой только тела таблицы;
  - реализована CSR-фича `src/features/projects/{app,ui,hooks,services}` с DTO-типами в `src/types/api/projects.ts`, валидацией ответов через Zod (`z.looseObject` + `satisfies z.ZodType<Dto>`), отменой запросов и защитой от гонок (`AbortController`), таблицей из трёх колонок («Наименование» — ссылка-заглушка, «Описание» — текст или `—`, «Действия» — активные кнопки-заглушки «Доступы» и «Поделиться» с tooltip) без фильтров/сортировок/пагинации, а также правым `Drawer` шириной `50%` со всей информацией из `GET /projects/{project_name}` (включая `changes` и дополнительные поля);
  - подключён экран проектов на корневом маршруте `/`, добавлены и обновлены unit/интеграционные тесты Vitest и Playwright E2E smoke-тест.
- Настроена инфраструктура сервера и автоматическая доставка обновлений презентаций (задача `003_ifnrastructure_and_projects_cicd`):
  - добавлено правило `.infra/` в `.gitignore` и создана локальная некоммитируемая документация `.infra/docs/` (`server.md`, `users-and-access.md`, `projects-cicd.md`) без приватных ключей, токенов и паролей;
  - на сервере (алиасы `tloom_teachloom`, `tloom_presupdate`, `tloom_loomupdate`) настроена выделенная группа `projects`, совместные права на `/var/projects` и каталог проектов (`2775` на каталоги, `g+rw` на файлы с сохранением битов `x` и `o+rX`), `core.sharedRepository=group`, стратегия `pull.rebase=true`, точечный `safe.directory` и неинтерактивный SSH-доступ к `github.com` для `presupdate` и `loomupdate` (с правами `0600` на приватный ключ и `~/.ssh/config`, включая исправление у `teachloom`);
  - добавлена отдельная SSH-пара `ed25519` для GitHub Actions (с ограничениями `authorized_keys` и сохранением существующего ключа оператора) и workflow `.github/workflows/deploy-projects.yml` в `igor-526/PresentationMaster` (триггеры `push` в `main` и `workflow_dispatch`, `permissions: {}`, `concurrency` с `cancel-in-progress: false`, строгая проверка `SSH_KNOWN_HOSTS`, отказ при грязной рабочей копии без `--autostash`, все 6 параметров в Repository secrets);
  - выполнена end-to-end проверка доставки временного `output/test_ci_sync/index.html` и его откат отдельным коммитом; обновлена ссылка на `.infra/docs` в `README.md`.
- Реализовано чтение проектов PresentationMaster в backend (задача `002_projects_read`):
  - добавлен отдельный `ProjectsSettings` с единственным абсолютным `PROJECTS_PATH`
    (по умолчанию `/srv/PresentationMaster/output`) и запись в `services/backend/.env.example`;
  - настроено read-only bind-монтирование каталога проектов (`create_host_path: false`)
    только для `backend-service` в `.docker-compose/docker-compose.backend.yml`
    (без секции `environment:`, все переменные передаются через `env_file`);
  - реализованы протокол `ProjectsReaderProtocol` (пакет `core/protocols/utils/`,
    модуль `project_reader_protocol.py`, импорт из `core.protocols.utils`),
    безопасный файловый адаптер `FileProjectsReader` (чтение `utf-8-sig`, `dir_fd`,
    `O_NOFOLLOW`, `O_NONBLOCK`, проверка прав корня, отказ от `NaN`/`Infinity` в JSON),
    сервис `ProjectsService` (`core/services/projects_service.py`), схемы `ProjectCard`,
    `ProjectDetail`, `ProjectChange` с русскими описаниями и сохранением доп. полей,
    DI-фабрика в `depends/utils.py` (без БД) и два маршрута: `GET /projects`
    (без верхнеуровневых `sources` и `changes`) и `GET /projects/{project_name}`
    (с `changes` в исходном порядке, без верхнеуровневого `sources`);
  - приведён к единому правилу baseline-файл `core/protocols/repositories/base_repository_protocol.py`,
    зафиксированы правила нейминга `*Protocol`/`*_protocol.py` и `*Service`/`*_service.py`,
    группировки утилит (`depends/utils.py`, пакет `core/protocols/utils/` с реэкспортом
    через `__init__.py`) и
    отсутствия `environment:` в backend Compose в агентных инструкциях;
  - добавлены изолированные тесты контракта, фильтрации `sources`/`changes`, OpenAPI,
    настроек, изоляции ошибок и безопасности путей при обоих значениях `DEBUG`;
  - обновлены `README.md` и `docs/instructions/backend.md`.
- Инициализирован проект TeachLoom на базе архитектурного шаблона (задача `001_init`):
  - установлен и настроен OpenSpec (генерация артефактов на русском языке);
  - очищен агентный пайплайн, skills и инструкции от артефактов Scripter,
    зафиксированы актуальные архитектурные правила;
  - очищен backend (`services/backend`) до чистого скелета Clean Architecture,
    зафиксирован Python `3.15.3`, обновлены зависимости, убраны Celery/Redis,
    порт `8400`, создана и применена первая миграция Alembic;
  - очищен frontend (`services/frontend`) до чистого скелета Next.js + Ant Design,
    обновлены зависимости, порты `3400` (Docker) и `3401` (`npm run dev`),
    добавлен базовый Playwright E2E smoke-тест;
  - обновлены `.docker-compose/*.yml`, `.env.example` и корневой `Makefile`.
