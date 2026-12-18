# Design

## Context

Мотивация и состав изменений описаны в `proposal.md` (разделы `Why` и `What Changes`). Работа опирается на согласованные решения пользователя (`1A, 2A, 3B, 4A`) и следующие факты текущего baseline:

- Backend (`services/backend`, Python 3.15, FastAPI `0.168.2`, Pydantic `2.14.4`) читает проекты из файловой системы через `ProjectsReaderProtocol` без таблиц БД. Обработчики исключений в `src/main.py` переводят `ClientError` и `RequestValidationError` в HTTP `400` со строковым `detail`, `NotFoundError` в `404`, `UnauthorizedError` в `401`, прочие исключения в `500`, а `Application.openapi()` удаляет `422` из схемы.
- Проверка в рантайме показала: `pydantic.AwareDatetime` принимает `"01.01"` и числовые строки как Unix-timestamp; `datetime` с `tzinfo=UTC` сериализуется Pydantic v2 с суффиксом `Z`, а со смещением `+03:00` сохраняет `+03:00`; FastAPI корректно парсит повторяемый `list[StrEnum]` с пустым элементом `""` (`?language=&language=EN` → `["", "EN"]`), а недопустимые значения (`RU`, `en`) переводятся в `RequestValidationError` → HTTP `400`.
- Frontend (`services/frontend`, Next.js 16 CSR-only, React 19, Ant Design 6, Zod 4, Vitest) уже содержит переиспользуемые примитивы `TableViewLayout`, `SortIndicator`, `EnumFilterPopover`, `TextFilterPopover`, `filterTrigger.ts` (`isTextFilterActive`, `isEnumFilterActive`) и `src/lib/sort.ts` (`nextSortState`). В `ProjectsScreen.tsx` при ошибке сейчас размонтируется `ProjectsTable`, а контейнер `projects-toolbar-actions` помечен `aria-hidden="true"`.

Ограничения:
- Бизнес-логика backend располагается только в сервисах; в `core/schemas/api` и `core/entities` — только структуры данных и валидация с `Field(default=..., description="...")` на русском языке.
- В `services/frontend/src/types/` допускаются только `import type` / `export type` без исполняемого кода, значений и Zod.
- Оба `Makefile` и `.docker-compose/docker-compose.backend.yml` (без `environment:`) не изменяются; репозиторий `igor-526/PresentationMaster` не затрагивается.

## Goals / Non-Goals

**Goals:**
- Реализовать единую строгую политику дат: UTC с суффиксом `Z` на выходе backend, отказ от наивных дат и числовых строк в `meta.json`, локальный человекочитаемый формат (`Сегодня/Вчера/Завтра в HH:MM` и `dd.mm.yyyy HH:MM`) на frontend.
- Добавить серверные вычисление `language`, фильтрацию (`language`, `name`, `description`) и одиночную сортировку (`sort_by`, `sort_dir`) в `GET /projects` без деградации существующего контракта ошибок и OpenAPI.
- Переиспользовать существующие UI-примитивы фильтров и сортировки, не допуская дублирования форматтеров дат, обрезки текста и списков языков.

**Non-Goals:**
- Множественная сортировка по нескольким колонкам, пагинация, серверный поиск по `changes` или дополнительным полям `meta.json`.
- Создание таблиц БД, репозиториев, сущностей, проекций или миграций Alembic.
- Переход на `re2` / внешние regex-движки (достаточно ограничения длины паттерна `<= 200` для личного сервиса преподавателя).
- Синхронизация фильтров с URL-строкой браузера или `localStorage`.
- Изменение колонки «Действия» или скиллов `PresentationMaster`.

## Decisions

### 1. Новые типы в `core/schemas/api/projects.py` и обоснование

В `services/backend/src/core/schemas/api/projects.py` (с реэкспортом из `core/schemas/api/__init__.py`) вводятся три `StrEnum` с русскими docstring:
- `ProjectLanguage`: `UNDEFINED = ""`, `EN = "EN"`, `CN = "CN"`.
- `ProjectSortBy`: `LANGUAGE = "language"`, `NAME = "name"`, `DESCRIPTION = "description"`.
- `SortDir`: `ASC = "asc"`, `DESC = "desc"`.

**Почему недостаточно скаляров (`str`):**
- Все три множества значений конечны и образуют часть публичного контракта `GET /projects` (и `ProjectCard.language`). При использовании `str` пришлось бы дублировать ручные проверки допустимых строк в роуте и сервисе, а OpenAPI потерял бы ограничение `enum`.
- `StrEnum` даёт единый источник истины для FastAPI (автоматическая проверка query-параметров → `RequestValidationError` → HTTP `400`), Pydantic (`ProjectCard.language`), статической типизации (`mypy`/`basedpyright`) и OpenAPI-схемы.
- Новые Pydantic-модели, проекции и исключения не вводятся (для ошибок параметров используется существующий `ClientError`).

### 2. Строгий парсинг и нормализация дат на backend

В `ProjectsService` добавляется приватный статический метод `_parse_utc_datetime(raw: object) -> datetime`:
1. Проверяет `isinstance(raw, str)` (иначе `ValueError`).
2. Вызывает `datetime.fromisoformat(raw)` (отклоняет `"01.01"`, `"1700000000"`, невалидные даты).
3. Проверяет `parsed.tzinfo is not None and parsed.utcoffset() is not None` (отклоняет наивные `"2026-12-18T10:00:00"` и даты без времени `"2026-12-18"`).
4. Возвращает `parsed.astimezone(UTC)`.

Поля `ProjectCard.created_at`, `ProjectCard.updated_at` и `ProjectChange.dt` переводятся на тип `datetime` с русскими `Field(default=..., description="...")`, указывающими UTC. В `ProjectsService._read` нормализуются `created_at`, `updated_at` и `dt` каждого элемента `changes` (с предварительной проверкой, что `changes` — `list`, а элементы — `dict`) до вызова `model_validate` / `_history.validate_python`. Любой `ValueError` при этом обрабатывается как повреждённый проект (пропуск в `list_projects`, HTTP `500` в `get_project`).

В `ProjectAccessService._to_response` применяется явное приведение:
- `created_at=access.created_at.astimezone(UTC)`
- `expires_at=access.expires_at.astimezone(UTC) if access.expires_at is not None else None`

**Альтернативы:**
- `pydantic.AwareDatetime` — отклонён, так как принимает `"01.01"` и Unix-timestamp (числа/числовые строки).
- Перенос нормализации в `BaseSchema` — отклонён, чтобы не смешивать бизнес-политику с транспортным базовым классом.
- Тип `str` в `ProjectCard`/`ProjectChange` с `.isoformat().replace("+00:00", "Z")` — отклонён ради единообразия OpenAPI (`format: date-time`) с `ProjectAccessResponse`.

### 3. Вычисление языка, фильтрация и одиночная сортировка

Вся логика сосредоточена в `ProjectsService`:
- **Язык (`_detect_language(project_name: str) -> ProjectLanguage`):** скомпилированные паттерны `^eng_` → `ProjectLanguage.EN`, `^cn_` → `ProjectLanguage.CN` (`re.IGNORECASE`), иначе `ProjectLanguage.UNDEFINED`. Значение записывается в `metadata["language"]` в `_read`, перезаписывая одноимённое поле из `meta.json` (аналогично `project_name` и `presentation_url`).
- **Валидация query-параметров (до вызова `self.reader.names()`):**
  - `sort_dir is not None and sort_by is None` → `ClientError("Нельзя указать направление сортировки без поля сортировки")`.
  - Для `name_pattern` и `description_pattern`: если значение `not None` и `value.strip() != ""`, проверяется `len(value) <= 200` (по исходной строке, без `strip()` самого паттерна, чтобы сохранять пробелы в регулярке) и выполняется `re.compile(value, re.IGNORECASE)`. При превышении длины или `re.error` поднимается `ClientError` с понятным русским сообщением.
- **Фильтрация:**
  - `languages`: если передан непустой список (`languages`), оставляются карточки с `card.language in set(languages)` (логика ИЛИ).
  - `name` / `description`: `pattern.search(card.name)` и `pattern.search(card.description)`. Разные фильтры комбинируются по логике И.
- **Сортировка:**
  - Карточки изначально собираются в порядке `sorted(self.reader.names())` (`project_name ASC`, учёт регистра).
  - Если `sort_by is None`, порядок не меняется.
  - Если `sort_by is not None`, `effective_dir = sort_dir or SortDir.ASC`. Используется стабильность Timsort в Python: один проход `cards.sort(key=..., reverse=(effective_dir is SortDir.DESC))` поверх уже отсортированного по `project_name ASC` списка. Это гарантирует детерминированный tie-breaker `project_name ASC` и при `asc`, и при `desc`.
  - Ключи сортировки:
    - `language` → словарь `_LANGUAGE_SORT_LABELS` (`EN`: `"Английский"`, `CN`: `"Китайский"`, `""`: `"Не определено"`).
    - `name` → `card.name.casefold()`.
    - `description` → `card.description.casefold()`.

### 4. Сервис-владелец и граф зависимостей маршрутов

| Маршрут | Сервис-владелец | Зависимости маршрута / сервиса |
| --- | --- | --- |
| `GET /projects` | `ProjectsService` | `require_teacher_access` (роутер) → `AuthService`; `get_projects_service` → `ProjectsReaderProtocol`, `project_access_settings.presentations_base_url` |
| `GET /projects/{project_name}` | `ProjectsService` | Те же |
| `GET /projects/{project_name}/accesses`, `POST /projects/{project_name}/accesses` | `ProjectAccessService` | Без изменений (`require_teacher_access`, `ProjectAccessRepositoryProtocol`, `ProjectsReaderProtocol`, `presentations_base_url`) |

В `api/projects.py` для `list_projects` добавляются query-параметры `language: Annotated[list[ProjectLanguage] | None, Query(description=...)] = None`, `name`, `description`, `sort_by`, `sort_dir` с русскими описаниями. Новых зависимостей у маршрутов и сервисов нет; `ProjectsService` по-прежнему зависит только от `ProjectsReaderProtocol` (из `core.protocols.utils`).

### 5. Общие клиентские утилиты (`src/lib/`)

- `services/frontend/src/lib/date.ts`: экспортирует `formatDateTime(value: string, now?: Date): string` (параметр `now` опциональный, по умолчанию `new Date()`, для детерминированных unit-тестов без фейковых таймеров). Сравнение календарного дня выполняется в локальном часовом поясе браузера через разность полночей `new Date(year, month, day)` (корректно переживает перевод часов DST, в отличие от деления разницы timestamp на `86400000`). Невалидная дата (`Number.isNaN(parsed.getTime())`) возвращает исходную строку `value`. Форматы: `Сегодня в HH:MM`, `Вчера в HH:MM`, `Завтра в HH:MM`, `dd.mm.yyyy HH:MM`.
- `services/frontend/src/lib/text.ts`: экспортирует `TruncatedTextResult` (тип) или импортирует/определяет `truncateText(text: string, max: number): { text: string; truncated: boolean }`:
  - `if (text.length <= max) return { text, truncated: false }`;
  - `if (max <= 0) return { text: "", truncated: text.length > 0 }`;
  - `if (max <= 3) return { text: ".".repeat(max), truncated: true }`;
  - иначе `{ text: `${text.slice(0, max - 3)}...`, truncated: true }`.

### 6. Типы, константы и слой сервисов frontend

- `services/frontend/src/types/api/projects.ts` (только `export type`): `ProjectLanguage = "" | "EN" | "CN"`, `ProjectSortBy = "language" | "name" | "description"`, `SortDir = "asc" | "desc"`, `ProjectsQueryDto = { languages?: ProjectLanguage[]; name?: string; description?: string; sortBy?: ProjectSortBy | null; sortDir?: SortDir | null }`, добавление `language: ProjectLanguage` в `ProjectCardDto`.
- `services/frontend/src/features/projects/services/projects.ts`:
  - `ProjectLanguageSchema = z.enum(["", "EN", "CN"])`, добавление `language: ProjectLanguageSchema` в `ProjectCardSchema`.
  - Константы `PROJECT_LANGUAGE_LABELS: Record<ProjectLanguage, string>` (`""`: `"Не определено"`, `"EN"`: `"Английский"`, `"CN"`: `"Китайский"`) и `PROJECT_LANGUAGE_OPTIONS` (в том же порядке для `EnumFilterPopover`).
  - `buildProjectsQueryString(query?: ProjectsQueryDto): string` — собирает `URLSearchParams` (повторяемый `language` для каждого выбранного значения, `name`/`description` только если `trim().length > 0`, `sort_by` и `sort_dir` только при заданном `sortBy`).
  - `fetchProjects(query?: ProjectsQueryDto, signal?: AbortSignal)` (или с объектом опций) вызывает `apiFetch("/projects" + (qs ? `?${qs}` : ""), { signal })`.

### 7. Состояние UI, debounce, сброс и отображение ошибок

- **Состояние и debounce:** в `ProjectsScreen` (или локальном хуке `useProjectsList` / отдельном хуке в `features/projects/hooks/`) разделяются `draft` (мгновенное состояние инпутов, мультивыбора и сортировки) и `appliedQuery` (параметры для `fetchProjects`).
  - Изменение `language` или `sort` обновляет `draft` и `appliedQuery` немедленно (с отменой незавершённого таймера debounce для текстовых полей не нужно терять ввод, поэтому при обновлении `language`/`sort` в `appliedQuery` подставляются текущие `applied` текстовые фильтры или синхронизируются текущие `draft` — проще обновлять `appliedQuery` из `draft` сразу либо хранить `debouncedName`/`debouncedDescription` отдельно через `useEffect`/`setTimeout(300)` и отменять таймер при сбросе).
  - При нажатии «Сбросить» активный таймер очищается через `clearTimeout`, `draft` и `appliedQuery` сбрасываются синхронно в исходное пустое состояние без ожидания `300 мс`.
  - `isResetDisabled` равен `true`, когда `!isEnumFilterActive(draft.languages) && !isTextFilterActive(draft.name) && !isTextFilterActive(draft.description) && sortBy === null`.
  - `useProjectsList(query)` сериализует `query` через `buildProjectsQueryString(query)` и использует эту строку в зависимостях `useEffect` (исключает лишние запросы при пересоздании объекта и при вводе одних пробелов). Предыдущий запрос отменяется через `AbortController`.
- **Кнопка «Сбросить»:** размещается в `data-testid="projects-toolbar-actions"` в правом слоте `toolbar` (атрибут `aria-hidden="true"` с контейнера удаляется). Используется `<Tooltip title="Сбросить все фильтры"><Button danger variant="outlined" icon={<FilterOutlined />} disabled={isResetDisabled} onClick={handleReset}>Сбросить</Button></Tooltip>`.
- **Сохранение `ProjectsTable` при ошибке:** в `ProjectsScreen` дочерний блок `TableViewLayout` оборачивается во flex-колонку (`display: flex; flex-direction: column; height: 100%; min-height: 0`). При `error !== null` сверху (`flex-shrink: 0`) рендерится `Alert` с кнопкой «Повторить», а ниже (`flex: 1; min-height: 0`) всегда остаётся смонтированный `ProjectsTable`.
- **UI-примитивы (`src/ui/`):** в `EnumFilterPopover`, `TextFilterPopover` и `SortIndicator` (и их типы в `src/types/ui/filters.ts`, `src/types/ui/primitives.ts`) добавляются опциональные пропы `ariaLabel` (и `inputAriaLabel`, `allowClear` в `TextFilterPopover`) с сохранением текущих значений по умолчанию, чтобы 3 колонки на одном экране имели различимые доступные имена, а существующие тесты примитивов остались совместимы.
- **Колонки `ProjectsTable`:**
  1. «Язык» (`key: "language"`, `width: 110`): в ячейке `<Tooltip title={label}><span style={{ display: "inline-block", width: "100%", minHeight: "1.2em" }} aria-label={value === "" ? label : undefined}>{value}</span></Tooltip>` — визуально пусто при `""`, но с ненулевой областью наведения. В шапке: заголовок + `SortIndicator` + `EnumFilterPopover`.
  2. «Наименование» (`key: "name"`, `width: "26%"`): `displayText = value.trim() ? value : record.project_name`, `truncateText(displayText, 50)`; если `truncated`, ссылка оборачивается в `<Tooltip title={displayText}>`. В шапке: заголовок + `SortIndicator` + `TextFilterPopover`.
  3. «Описание» (`key: "description"`): `displayText = value.trim() ? value : "—"`; если `value.trim()`, `truncateText(value, 90)` и `Tooltip` только при `truncated`. В шапке: заголовок + `SortIndicator` + `TextFilterPopover`.
  4. «Действия» (`key: "actions"`, `width: 120`): без изменений.
- **Drawers:**
  - В `ProjectDetailDrawer`: добавить `language` в `KNOWN_PROJECT_KEYS`, вывести строку «Язык» (`PROJECT_LANGUAGE_LABELS[project.language]`), форматировать `created_at`, `updated_at` и `change.dt` через `formatDateTime` из `@/lib/date`.
  - В `ProjectAccessesDrawer`: удалить локальные `DATE_TIME_FORMATTER` и `formatDateTime`, импортировать `formatDateTime` из `@/lib/date`.

## Risks / Trade-offs

- **[Локальные/тестовые `meta.json` с наивными датами начнут отклоняться]** → Все 5 реальных проектов `PresentationMaster` уже проверены и содержат ISO-даты со смещением `+03:00` или `Z`; в `docs/instructions/backend.md` и `docs/CHANGELOG.md` фиксируется breaking-требование к `meta.json`, а фикстуры тестов backend обновляются.
- **[Изменение типа `created_at`/`updated_at`/`dt` на `datetime` в OpenAPI]** → В JSON формат остаётся строкой ISO 8601 с `Z`, но в OpenAPI появляется `format: date-time` (единообразно с `ProjectAccessResponse`).
- **[Медленные регулярные выражения (ReDoS)]** → Ограничение длины паттерна `<= 200` и приватный характер сервиса (один преподаватель за авторизацией) минимизируют риск; при необходимости в будущем возможен переход на `google-re2` без изменения API-контракта.
- **[Смена `projects` на 4 колонки и обязательное поле `language` в `e2e/smoke.spec.ts`]** → `e2e/smoke.spec.ts` и все unit-фикстуры проектов явно включены в write scope и чеклист задач.
- **[Порядок сортировки `language` завязан на русские названия]** → Зафиксировано пользовательским решением `4A` (`Английский` < `Китайский` < `Не определено`); в Unicode порядок первых букв `А`, `К`, `Н` совпадает с русским алфавитом.
