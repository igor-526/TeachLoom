# Design

## Context

Мотивация и состав изменений описаны в `proposal.md`.

**Исходная база TeachLoom (на 2026-12-18):**
- **Backend** (`services/backend`): FastAPI на Python `3.15.3`, Pydantic v2, `pydantic-settings`, SQLAlchemy Core (asyncpg), Alembic, `uv`. Маршруты смонтированы без префикса `/api`: `GET /health`, `GET /projects`, `GET /projects/{project_name}`. `CORSMiddleware` сейчас настроен с `allow_credentials=False` и явным списком `DEFAULT_CORS_ORIGINS` (`localhost:3400/3401`, `127.0.0.1:3400/3401`). Обработчики ошибок в `main.py` документируют только `400`, `404`, `500` со схемой `{"detail": "<string>"}` (`additionalProperties: False`), без `422` в OpenAPI и без traceback (`debug=False`). В `.docker-compose/docker-compose.backend.yml` переменные передаются исключительно через `env_file` (`services/backend/.env`), секция `environment:` отсутствует.
- **Frontend** (`services/frontend`): Next.js 16 (App Router, `output: "standalone"`), React 19, TypeScript 6, Ant Design 6, Zod 4, Vitest, Playwright, без Tailwind. В `src/api/client.ts` `apiFetch` сейчас не задаёт `credentials: "include"` и не обрабатывает `401` refresh. Задача `004_frontend` завершена и закоммичена (`HEAD 8a0c22877dcf9208967a45884e6c0b7aa81e86cd`; main specs `frontend-navigation`, `projects-ui`, `table-view-layout` синхронизированы): добавлены `ConfigProvider ruRU` в `AppProviders.tsx`, боковое сворачиваемое меню в `MainScreenLayout.tsx` со слотом `.main-screen__actions-slot` и фича `src/features/projects`.

**Референс (`EqSiteCMS_WSL`, `/srv/eqSiteCMS/services/{backend,frontend}`):**
- Backend использует stateless JWT (`PyJWT`, `HS256`, `sub`, `exp`, `token_type` = `access` / `refresh`) в `HttpOnly` cookie `access_token` (15 мин) и `refresh_token` (7 дней), `SameSite=Lax`, `Path=/`, `Secure = not DEBUG`. Хотя в референсе есть `models/tokens.py` и `token_repository.py`, в коде они не используются. Хеширование паролей — `passlib.hash.pbkdf2_sha256`. Маршруты: `POST /api/auth/login`, `POST /api/auth/refresh`, `GET /api/auth/me`, `POST /api/auth/logout` (`204`), `POST /api/auth/register` (отключён). Защита — через `Depends(get_current_user)`.
- Frontend использует `credentials: "include"`, single-flight `attemptRefresh()` в `api/client.ts` с повтором исходного запроса при `401`, `UserContext` (в `src/contexts/`), `useAuthGuard`, маршрут `(open)/login/page.tsx` (Tailwind + Ant Design, поля `username` + `password`) и `logout` в `(protected)/layout.tsx`.

## Goals / Non-Goals

**Goals:**
- Повторить проверенную модель cookie-авторизации `EqSiteCMS_WSL` для единственного преподавателя без логина и с полным отключением защиты при отсутствии/пустом `TEACHER_PASSWORD_HASH`.
- Строго соблюсти архитектурные правила TeachLoom (`.agents/skills/project-pipeline/SKILL.md`, `agents/planner.md`, `agents/quality_gate.md`, `.agents/skills/frontend/SKILL.md`) без обходных путей.
- Обеспечить совместимость с Python `3.15.3` (без устаревших несовместимых зависимостей).
- Спроектировать backend и frontend так, чтобы их можно было реализовать поэтапно (сначала backend + цель `make be-hash-password`, затем frontend для проверки E2E против живого backend).

**Non-Goals:**
- Авторизация и учётные записи учеников, роли/RBAC, HTTP `403`, управление пользователями и `/auth/register`.
- Хранение refresh-токенов, чёрные списки (revocation list) в БД/Redis, миграции Alembic.
- Изменение `.docker-compose/docker-compose.backend.yml` и `services/backend/Makefile` (корневой `Makefile` изменяется **только** для добавления цели `be-hash-password` по прямой просьбе пользователя).
- Rate limiting на `/auth/login`, смена пароля через UI, закрытие `/docs`/`/openapi.json` (может быть вынесено в отдельную задачу или настроено на уровне reverse proxy).

## Decisions

### 1. Хеширование паролей (совместимость с `EqSiteCMS_WSL` и Python 3.15.3)
- **Решение:** использовать формат `pbkdf2-sha256` (`$pbkdf2-sha256$<rounds>$<ab64_salt>$<ab64_digest>`), полностью совместимый с `passlib.hash.pbkdf2_sha256` из `EqSiteCMS_WSL`, но реализовать через стандартную библиотеку Python (`hashlib.pbkdf2_hmac`, `secrets.token_bytes`, `base64` с ab64-кодированием `.` вместо `+` без `=`, `hmac.compare_digest`) в `services/backend/src/utils/security.py`. Для генерации новых хешей (`hash_password`) использовать `600_000` раундов (рекомендация OWASP для PBKDF2-HMAC-SHA256) и 16-байтную соль; при проверке (`verify_password`) принимать любое валидное положительное число раундов из строки хеша (включая `29000` из `EqSiteCMS_WSL`).
- **Альтернативы:**
  - `passlib==1.7.4`: не поддерживается с 2020 года, зависит от удалённых/устаревших модулей (`crypt` в 3.13+, `pkg_resources`), высок риск поломки на Python `3.15.3`.
  - `argon2-cffi` / `bcrypt`: требуют нативных C-колёс (дополнительный риск под `3.15.3`) и несовместимы с форматом `EqSiteCMS_WSL`.
- **Генерация хеша (корневой `Makefile`):** по прямой просьбе пользователя в корневой `Makefile` (секция `# =====BACKEND=====`, с добавлением в `.PHONY`; без изменения `services/backend/Makefile`) добавляется цель **`be-hash-password`** (по конвенции префикса `be-`, как у `be-build`, `be-migrate`, `be`, `be-attach`).
  - **Контракт команды:**
    - запускается из корня репозитория с префиксом `@` (без эха рецепта): `PYTHONPATH=src uv run --directory $(SERVICES_DIR)/backend --no-sync python -c ...`; `--directory` переключает рабочий каталог в `services/backend` до запуска Python (поэтому `PYTHONPATH=src` указывает на `services/backend/src`), `--no-sync` не инициирует обращение к сети или обновление `.venv`/`uv.lock` после предварительного `cd services/backend && uv sync --locked`;
    - импортирует только `utils.security.hash_password` (не импортирует `settings` и не читает `services/backend/.env`, поэтому работает до настройки `.env`);
    - запрашивает пароль интерактивно без отображения через `getpass('Пароль: ')` (без передачи пароля в аргументах CLI и истории shell; приглашение пишется в `/dev/tty` или `stderr`, не засоряя `stdout`);
    - проверяет непустоту строго через `if not pwd` (пробелы не обрезаются, так как они допустимы в `TeacherLoginRequest(min_length=1)`): при пустой строке печатает сообщение об ошибке в `stderr` и завершается с ненулевым кодом (`exit != 0`), без вывода самого пароля;
    - печатает в `stdout` строку `TEACHER_PASSWORD_HASH='$pbkdf2-sha256$...'` в одинарных кавычках (готово для вставки в `services/backend/.env`, защищает `$` от интерполяции);
    - отдельный непокрытый тестами блок `if __name__ == "__main__"` в `services/backend/src/utils/security.py` не добавляется.
  - **Рецепт в корневом `Makefile`:**
    ```makefile
    be-hash-password:
    	@PYTHONPATH=src uv run --directory $(SERVICES_DIR)/backend --no-sync python -c "import sys; from getpass import getpass; from utils.security import hash_password; pwd = getpass('Пароль: '); sys.exit('Ошибка: пароль не может быть пустым') if not pwd else print(\"TEACHER_PASSWORD_HASH='\" + hash_password(pwd) + \"'\")"
    ```
  - Команда документируется в `docs/instructions/makefile.md` и `docs/instructions/backend.md`.

### 2. Формат и срок жизни токенов (stateless JWT)
- **Решение:** использовать `PyJWT` (`pyjwt>=2.10.1`, чистый Python для `HS256`, без `cryptography`). Payload токена: `{"sub": "teacher", "exp": <utc_timestamp>, "token_type": "access" | "refresh"}`. Декодирование требует обязательного наличия `["exp", "sub", "token_type"]` и фиксированный алгоритм `HS256`. Сроки жизни по умолчанию как в `EqSiteCMS_WSL`: `ACCESS_TOKEN_EXPIRES_IN_MINUTES=15`, `REFRESH_TOKEN_EXPIRES_IN_DAYS=7`.
- **Альтернативы:** хранение токенов в PostgreSQL/Redis — отклонено, так как даже в референсе `models/tokens.py` не используется, а для одного преподавателя stateless JWT с коротким TTL `access_token` и ротацией `refresh_token` достаточно.

### 3. Конфигурация `AuthSettings` и экранирование `$` в `.env`
- **Решение:** добавить в `services/backend/src/settings.py` класс `AuthSettings(BaseSettings)` (по аналогии с `ProjectsSettings`, `env_file=".env"`, `env_file_encoding="utf-8"`, `extra="ignore"`):
  - `teacher_password_hash: SecretStr | None = Field(default=None, alias="TEACHER_PASSWORD_HASH")`
  - `secret_key: SecretStr = Field(default=SecretStr(""), alias="SECRET_KEY")`
  - `jwt_algorithm: str = Field(default="HS256", alias="JWT_ALGORITHM")`
  - `access_token_expires_in_minutes: int = Field(default=15, alias="ACCESS_TOKEN_EXPIRES_IN_MINUTES", ge=1)`
  - `refresh_token_expires_in_days: int = Field(default=7, alias="REFRESH_TOKEN_EXPIRES_IN_DAYS", ge=1)`
  - `cookie_secure: bool | None = Field(default=None, alias="AUTH_COOKIE_SECURE")`
  - `environment: str = Field(default="development", alias="ENVIRONMENT")` (для проверки слабых `SECRET_KEY` в production без циклической связности с `Settings`).
- **Нормализация и fail-fast:**
  - Если `TEACHER_PASSWORD_HASH` отсутствует либо после `.strip()` равен `""`, он нормализуется в `None`, и свойство `is_enabled` возвращает `False`. При `is_enabled == False` `SECRET_KEY` не требуется (локальный запуск и изолированные тесты с пустым `os.environ` работают без настройки).
  - Если `is_enabled == True`:
    - проверяется формат хеша через `is_valid_password_hash(...)` (4 сегмента, префикс `$pbkdf2-sha256$`, целые раунды `>= 1`, валидные ab64-строки соли и дайджеста) — при ошибке выбрасывается `ValueError` **без включения самого хеша** в текст ошибки;
    - проверяется, что `secret_key.get_secret_value().strip()` не пуст (в `environment.lower() == "production"` также запрещаются заглушки `{"", "app", "changeme", "secret", "your-secret-key", "<generate-a-random-jwt-secret>"}`);
    - проверяется `jwt_algorithm == "HS256"`.
- **Экранирование `$` в `.env` / Docker Compose:** хеш `$pbkdf2-sha256$...` содержит символы `$`. В `services/backend/.env` значение необходимо заключать в **одинарные кавычки**: `TEACHER_PASSWORD_HASH='$pbkdf2-sha256$600000$...'`. В `python-dotenv` (`pydantic-settings`) и при парсинге `docker compose --env-file` / `env_file` одинарные кавычки предотвращают интерполяцию `$VAR` (в отличие от `environment:` в `docker-compose.yml`, где потребовалось бы `$$`, а `environment:` в проекте запрещён). Fail-fast валидация формата хеша дополнительно защищает от незамеченной порчи значения при загрузке `.env`.
- **Отличие от `EqSiteCMS_WSL`:** в референсе `SECRET_KEY` имел небезопасный дефолт `"your-secret-key"` (проверялся только в `production`), и не было режима отключения по отсутствующему хешу.

### 4. Параметры cookie (динамический `Secure`)
- **Решение:** вычислять флаг `secure` на момент обработки запроса функцией `_is_secure_cookie() -> bool`: `auth_settings.cookie_secure if auth_settings.cookie_secure is not None else (not settings.debug)`.
  - `access_token`: `httponly=True`, `secure=_is_secure_cookie()`, `samesite="lax"`, `path="/"`, `max_age=auth_settings.access_token_expires_in_minutes * 60`.
  - `refresh_token`: `httponly=True`, `secure=_is_secure_cookie()`, `samesite="lax"`, `path="/"`, `max_age=auth_settings.refresh_token_expires_in_days * 24 * 60 * 60`.
  - Удаление в `POST /auth/logout` передаёт те же `path="/"`, `httponly=True`, `secure=_is_secure_cookie()`, `samesite="lax"`.
  - Все ответы `/auth/*` и обработчик `401` добавляют заголовок `Cache-Control: no-store`.
- **Отличие от `EqSiteCMS_WSL`:** в референсе `secure_cookie = settings.debug is False` вычислялось один раз при импорте модуля (усложняло тесты и не позволяло переопределить для HTTP-сети при `DEBUG=false`), а также удалялась legacy-cookie `/api/auth/refresh` (в TeachLoom её нет).

### 5. Контракт ошибок `401` и единый формат ответов
- **Решение:**
  - В `services/backend/src/core/exceptions/base.py` добавить `UnauthorizedError(AppError)` (не наследник `ClientError`, так как у него отдельная HTTP-семантика `401`, а не `400`). Реэкспортировать в `core/exceptions/__init__.py`.
  - В `main.py` добавить `@app.exception_handler(UnauthorizedError)` → `JSONResponse(status_code=401, content={"detail": str(exc)}, headers={"Cache-Control": "no-store"})`.
  - Статус `401` документировать в OpenAPI явно на маршрутах, которые могут его возвращать (`POST /auth/login`, `POST /auth/refresh`, `GET /projects`, `GET /projects/{project_name}`), с той же схемой `{"detail": "<string>"}` (`additionalProperties: False`). Общую константу `UNAUTHORIZED_RESPONSE` поместить в `services/backend/src/api/responses.py` (или `api/__init__.py`) — **без** импорта `main` из `api/` (во избежание циклических импортов).
  - В `POST /auth/logout` возвращать `200 {"status": "ok"}` (а не `204` как в `EqSiteCMS_WSL`), чтобы соблюсти контракт TeachLoom «успех `200`/`202`» и единообразие с `login`/`refresh`.
  - В `POST /auth/refresh` при отсутствии cookie `refresh_token` пробрасывать `None` в `AuthService.refresh(None)` → `UnauthorizedError` → `401 {"detail": "..."}` (а не `401 {"status": "denied"}` из `api/auth.py`, как в `EqSiteCMS_WSL`).
  - Заголовок `WWW-Authenticate: Bearer` не добавляется, так как используется cookie-авторизация, а не Bearer-токен.

### 6. Маршруты, сервис-владелец и граф зависимостей backend

Префикс `/api` не используется (в соответствии с текущими `/health` и `/projects` в TeachLoom; отличие от `/api/auth` в `EqSiteCMS_WSL`).

| Маршрут | Доступ | Сервис-владелец | Зависимости маршрута (DI) | Ответы OpenAPI |
|---|---|---|---|---|
| `GET /health` | Публичный | — | — | `200, 400, 404, 500` |
| `GET /auth/status` | Публичный | `AuthService.get_status` | `get_auth_service`, `Cookie(access_token)` | `200, 400, 404, 500` |
| `POST /auth/login` | Публичный | `AuthService.login` | `get_auth_service`, body `TeacherLoginRequest` | `200, 400, 401, 404, 500` |
| `POST /auth/refresh` | Публичный | `AuthService.refresh` | `get_auth_service`, `Cookie(refresh_token)` | `200, 400, 401, 404, 500` |
| `POST /auth/logout` | Публичный | — (очистка cookie) | `Response` | `200, 400, 404, 500` |
| `GET /projects` | Защищённый | `ProjectsService.list_projects` | router `Depends(require_teacher_access)` + `get_projects_service` | `200, 400, 401, 404, 500` |
| `GET /projects/{project_name}` | Защищённый | `ProjectsService.get_project` | router `Depends(require_teacher_access)` + `get_projects_service` | `200, 400, 401, 404, 500` |
| `GET /docs`, `/redoc`, `/openapi.json` | Публичный | FastAPI built-in | — | built-in |

- **Граф зависимостей:**
  - `get_security()` (`depends/utils.py`) → `SecurityProtocol | None` (`None` при отключённой защите, иначе `JwtSecurity(...)` с параметрами из `auth_settings`).
  - `get_auth_service(security)` (`depends/services.py`) → `AuthService(security=security, password_hash=...)`.
  - `require_teacher_access(auth_service, access_token)` (`depends/auth.py`) → вызывает `auth_service.verify_access(access_token)`. Размещается в отдельном `depends/auth.py`, чтобы `depends/services.py` оставался строго каталогом фабрик сервисов (п. 8 `agents/quality_gate.md`).
  - В `api/projects.py` и `api/auth.py` не используются модульные алиасы `Annotated[..., Depends(...)]` — зависимости указываются прямо в параметрах функции или в `dependencies=[Depends(...)]` роутера.
  - `ProjectsService` **не** зависит от `AuthService` (разделение ресурсов).
- **Почему DI-зависимость, а не ASGI-middleware:** как в `EqSiteCMS_WSL`, FastAPI-зависимость корректно взаимодействует с `CORSMiddleware`, глобальным `@app.exception_handler(UnauthorizedError)` и `app.dependency_overrides` в тестах, без хрупкого списка строковых префиксов путей.

### 7. CORS
- **Решение:** в `main.py` переключить `CORSMiddleware` на `allow_credentials=True`. В `Settings.parse_cors_origins` (или отдельном валидаторе `cors_origins` в `settings.py`) отклонять `"*"` через `ValueError`.
- **Альтернативы:** `SplitCORSMiddleware` из `EqSiteCMS_WSL` — не нужен, так как в TeachLoom нет публичного анонимного каталога с `Access-Control-Allow-Origin: *` и нет callback-маршрутов.

### 8. Архитектура backend и обоснование каждого нового типа

Все импорты соблюдают инварианты `quality_gate.md`:
- `from core.protocols.utils import SecurityProtocol` (внутри пакета `core/protocols/utils/` — относительный импорт).
- `from core.services import AuthService`.
- `from core.schemas import AuthTokenPair` (для внутренней проекции).
- `from core.schemas.api import AuthActionResponse, AuthStatusResponse, TeacherLoginRequest`.
- `from core.exceptions import UnauthorizedError`.
- `AuthService` не импортирует `fastapi`, `settings`, `utils`, `repositories`; `JwtSecurity` при невалидном/просроченном токене бросает `ValueError` (по аналогии с `FileProjectsReader`), а `AuthService` переводит его в `UnauthorizedError`.

**Новые типы и обоснование (у всех Pydantic-моделей — русский docstring и `Field(default=..., description="...")`):**
1. `AuthSettings` (`settings.py`, `BaseSettings`) — изолированный блок настроек авторизации по аналогии с `ProjectsSettings`; скалярами в `Settings` неудобно отделять правила `is_enabled` и валидации пары `TEACHER_PASSWORD_HASH` + `SECRET_KEY`.
2. `UnauthorizedError` (`core/exceptions/base.py`, `AppError`) — исключение для HTTP `401`; нельзя переиспользовать `ClientError`, так как тот мапится на `400`.
3. `SecurityProtocol` (`core/protocols/utils/security_protocol.py`, `Protocol`) — контракт криптографического адаптера (хеширование/проверка пароля, выпуск/декодирование JWT), изолирует `AuthService` от `utils/security.py` и `PyJWT`.
4. `JwtSecurity` (`utils/security.py`) — реализация `SecurityProtocol` на базе `hashlib.pbkdf2_hmac` + `PyJWT`.
5. `AuthService` (`core/services/auth_service.py`) — сервис-владелец доменной логики авторизации (статус, вход, обновление, проверка доступа).
6. `TeacherLoginRequest` (`core/schemas/api/auth.py`, `BaseSchema`) — входной DTO `POST /auth/login` (`password: str`, `min_length=1`); заменяет `LoginData` без `username`, нужен для JSON-тела и OpenAPI.
7. `AuthStatusResponse` (`core/schemas/api/auth.py`, `BaseSchema`) — выходной DTO `GET /auth/status` (`enabled: bool`, `authenticated: bool`); два независимых признака нельзя выразить одним скаляром.
8. `AuthActionResponse` (`core/schemas/api/auth.py`, `BaseSchema`) — выходной DTO `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` (`status: Literal["ok"]`); единый объектный контракт OpenAPI.
9. `AuthTokenPair` (`core/schemas/projections/auth.py`, `BaseSchema`) — внутренняя проекция (`access_token: str`, `refresh_token: str`), возвращаемая из `AuthService.login`/`refresh` в `api/auth.py` для записи в `HttpOnly` cookie; размещена в `projections/`, а не в `api/`, чтобы токены никогда не попали в публичную JSON-схему OpenAPI.

Сущности в `core/entities/` и репозитории не добавляются (у одного преподавателя нет записей в БД).

### 9. Архитектура frontend (CSR-only, согласовано с `004-frontend`)
- **HTTP-клиент (`src/api/client.ts`, `src/types/api/http.ts`, `src/lib/authEvents.ts`):**
  - В `apiFetch` добавить `credentials: init.credentials ?? "include"`.
  - В `ApiFetchOptions` добавить `skipAuthRefresh?: boolean`.
  - Вынести single-flight `attemptAuthRefresh(): Promise<boolean>` в `src/api/client.ts` (и реэкспортировать в `src/api/index.ts`): один общий `refreshPromise` на все конкурентные `401`, вызывает `fetch(joinUrl(root, "/auth/refresh"), { method: "POST", credentials: "include", headers: { Accept: "application/json" } })`.
  - При `response.status === 401`, если `!skipAuthRefresh` и путь не входит в `{"/auth/login", "/auth/refresh", "/auth/logout", "/auth/status"}`: не вызывать `notifyApiError` сразу; дождаться `attemptAuthRefresh()`; при `true` повторить исходный запрос один раз с `skipAuthRefresh: true`; при `false` вызвать зарегистрированный обработчик `notifyUnauthorized()` из `src/lib/authEvents.ts` (по аналогии с `src/lib/notifications.ts`, без привязки `src/api` к React, `features` или `window.location.href`) и выбросить `ApiClientError(401, detail)` без toast-спама.
- **Типы (`src/types/api/auth.ts`):** только `export type` (`AuthStatusDto`, `AuthActionDto`, `TeacherLoginRequestDto`, `AuthPhase`, `AuthContextValue`), без runtime-кода и Zod.
- **Фича `src/features/auth/` (строго 4 каталога, без файлов в корне, без `src/contexts/`):**
  - `services/auth.ts`: Zod-схемы `AuthStatusSchema` и `AuthActionSchema` с `satisfies z.ZodType<Dto>`; функции `fetchAuthStatus(signal?)`, `loginTeacher(password)`, `refreshTeacherSession()` (вызывает `attemptAuthRefresh()`), `logoutTeacher()`. Все вызовы используют `skipAuthRefresh: true` и `notify: false`.
  - `hooks/useAuth.tsx`: экспортирует `AuthProvider` и `useAuth()`. При монтировании запрашивает `fetchAuthStatus(controller.signal)`; при `{ enabled: true, authenticated: false }` однократно вызывает `refreshTeacherSession()`; при ошибке переводит в `phase: "error"` (fail-closed). Подписывается на `setUnauthorizedHandler` для сброса `phase` в `"unauthenticated"`. Методы: `login(password)`, `logout()`, `retry()`.
  - `ui/LoginScreen.tsx` + `ui/login-screen.css`: полноэкранная центрированная форма Ant Design (`Card`, `Form`, `Input.Password` с `LockOutlined`, `Button`, `Alert`, `Typography.Title`) на обычном CSS (**без Tailwind**). Единственное поле — «Пароль» (`required`, `autoComplete="current-password"`, `autoFocus`).
  - `ui/AuthGate.tsx` + `ui/auth-gate.css`: принимает компонент оболочки через проп `Layout: ComponentType<{ actions?: ReactNode; children: ReactNode }>` (без импорта `@/app` внутри `src/features/auth/`) и управляет рендером по `phase` и `usePathname()`:
    - `loading` → центрированный `Spin` (без `Layout` и без `children`, чтобы не стартовать `GET /projects`).
    - `error` → центрированный `Alert` + кнопка «Повторить».
    - `unauthenticated` → при `pathname !== "/login"` вызывает `router.replace("/login")` в `useEffect` и возвращает `null`; при `pathname === "/login"` рендерит `{children}` (без `Layout`).
    - `authenticated` → при `pathname === "/login"` вызывает `router.replace("/")` в `useEffect` и возвращает `null`; иначе рендерит `<Layout actions={enabled ? <LogoutButton /> : undefined}>{children}</Layout>` (где `LogoutButton` — `IconButton` из `@/ui` с `LogoutOutlined` и `tooltip="Выйти"`).
  - `app/page.tsx`: `"use client"`, возвращает строго `<LoginScreen />`.
- **Интеграция в `src/app/` (минимальный diff относительно `004-frontend`):**
  - `src/app/login/page.tsx`: тонкая обёртка, монтирующая `LoginPage` из `@/features/auth/app/page`.
  - `src/app/MainScreenLayout.tsx`: добавить опциональный проп `actions?: ReactNode`; когда `actions` передан, отрендерить его внутри `.main-screen__actions-slot` (с `aria-hidden={actions ? undefined : "true"}`). Существующие вызовы `<MainScreenLayout>{children}</MainScreenLayout>` и `MainScreenLayout.test.tsx` остаются полностью совместимыми.
  - `src/app/layout.tsx`: импортирует `MainScreenLayout` локально (только в `src/app/layout.tsx`, не в `src/features/auth/`) и заменяет `<MainScreenLayout>{children}</MainScreenLayout>` на `<AuthProvider><AuthGate Layout={MainScreenLayout}>{children}</AuthGate></AuthProvider>` внутри `<AppProviders>` (без изменения `AppProviders.tsx` и `page.tsx`), чтобы `MainScreenLayout` не дублировался, `/login` рендерился без общей оболочки, а фича не нарушала границы слоёв. Передача ссылки на `MainScreenLayout` из Server Component `layout.tsx` в Client Component `AuthGate` валидна в Next.js App Router, так как `MainScreenLayout` является Client Component (`"use client"`).

### 10. Последовательность реализации
- **Этап A (Backend + корневой `Makefile`)** реализуется первым (включая добавление цели `be-hash-password` в корневой `Makefile`).
- **Этап B (Frontend)** затрагивает `src/app/layout.tsx`, `src/app/MainScreenLayout.tsx`, `src/api/client.ts` и `e2e/smoke.spec.ts`. Блокировка со стороны `004_frontend` снята (`004_frontend` завершена и закоммичена в `8a0c228`), но Этап B по-прежнему выполняется **после Этапа A** для проверки E2E против живого backend.

## Risks / Trade-offs

- **[Интерполяция `$` в `TEACHER_PASSWORD_HASH`]** → Пользователь может записать хеш без одинарных кавычек, и `dotenv`/shell повредит строку. *Mitigation:* команда `make be-hash-password` сразу выводит строку в одинарных кавычках (`TEACHER_PASSWORD_HASH='...'`), явная инструкция об одинарных кавычках в `.env.example` и `docs/instructions/backend.md`, fail-fast валидация формата хеша при старте `AuthSettings`, плюс unit-тест загрузки хеша из временного `.env` файла через `pydantic-settings` и live smoke-тест в Docker Compose.
- **[Совместимость `PyJWT` с Python `3.15.3`]** → В случае задержки обновления `pyjwt` может потребоваться проверка при `uv add`. *Mitigation:* `pyjwt` — чистый Python без C-расширений; при установке зафиксировать точную версию в `uv.lock`.
- **[Cookie `Secure` по HTTP в локальной сети при `DEBUG=false`]** → Браузеры не отправляют `Secure`-cookie на не-localhost HTTP-адреса (например `http://192.168.x.x:8400`). *Mitigation:* добавлена явная переменная `AUTH_COOKIE_SECURE` (`true`/`false`), переопределяющая `not DEBUG`.
- **[Stateless `logout` без revoke-списка]** → После `POST /auth/logout` уже перехваченный `access_token` формально валиден до истечения TTL (15 мин). *Mitigation:* приемлемо для одного преподавателя в TeachLoom (совпадает с `EqSiteCMS_WSL`), короткий TTL `access_token`; при необходимости в будущем можно добавить `jti` + Redis/БД.
- **[Публичный Swagger/OpenAPI]** → `/docs`, `/redoc`, `/openapi.json` остаются доступными без cookie. *Mitigation:* схемы не содержат секретов и данных проектов; при необходимости в production их можно закрыть на уровне reverse proxy или отдельной задачей.
- **[Прямой запрос `/projects` в `e2e/smoke.spec.ts` при включённой защите]** → В коммите `8a0c228` (`004_frontend` завершена, конфликт снят) существующий E2E-тест `smoke.spec.ts` вызывает `request.get(${API_BASE_URL}/projects)` без cookie. *Mitigation:* на Этапе B адаптировать E2E с проверкой `GET /auth/status` (и авторизацией при `enabled: true`), сохранив работоспособность при отключённой защите.
- **[Отсутствие `src/contexts/` и Tailwind в TeachLoom]** → Слепое копирование `EqSiteCMS_WSL` нарушило бы `frontend/SKILL.md`. *Mitigation:* `AuthProvider` размещён в `src/features/auth/hooks/useAuth.tsx`, стили формы написаны на обычном CSS с компонентами Ant Design.

## Migration Plan

1. **Без даунтайма и миграций БД:** при развёртывании без `TEACHER_PASSWORD_HASH` в `services/backend/.env` система продолжает работать полностью в прежнем режиме (защита отключена).
2. **Включение защиты:**
   - сгенерировать `TEACHER_PASSWORD_HASH` командой `make be-hash-password` (см. `docs/instructions/backend.md` и `docs/instructions/makefile.md`) и случайный `SECRET_KEY` (например `openssl rand -hex 32`);
   - добавить обе переменные в `services/backend/.env` (хеш — в одинарных кавычках `'...'`), при необходимости задать `AUTH_COOKIE_SECURE`;
   - пересобрать/перезапустить backend (`make be-build && make be`) и (после этапа B) frontend (`make fe-build && make fe`).
3. **Откат:** удалить или очистить `TEACHER_PASSWORD_HASH` в `services/backend/.env` и перезапустить backend — защита немедленно отключается без изменений БД.
