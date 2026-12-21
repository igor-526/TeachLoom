# Backend

Прочитайте [общий пайплайн](../.agents/skills/project-pipeline/SKILL.md),
выполняйте раздел Backend и более узкий scope handoff. Write scope может
включать `services/backend/**` и, по явной выдаче, `services/frontend/**`,
frontend compose/Dockerfile, CORS и frontend skills/инструкции. Правила UI —
[frontend skill](../.agents/skills/frontend/SKILL.md). Запуск и проверки:
[backend](../docs/instructions/backend.md), [frontend](../docs/instructions/frontend.md).
После правок frontend обязательно пересоберите контейнер (`make fe-build && make fe`
или `up -d --build` из frontend skill) для ручной проверки UI и зафиксируйте
команды/exit code в brief. В brief дополняйте только `## Backend`. Обновляйте
документацию и «Не выпущено» через общий `versioning`; smoke — через общий `smoke`.
Передайте router факты, проверки и риски для gate, не архивируйте change и не
создавайте commit/tag по окончании реализации.

## Запреты и правила по коду backend

- Бизнес-логика только в `core/services`, в Entity — данные и доменная валидация.
- Группируйте методы, сущности, протоколы и репозитории по ресурсу.
  Внедряйте профильный сервис прямо в маршрут, без общего фасада и отдельного
  модуля функций. Проверяйте реальные фабрики: не подключайте зависимости,
  нужные только одной операции, к сборке остальных маршрутов.
- DTO группируйте по ресурсу в `core/schemas/api/<resource>.py` и реэкспортируйте
  через `core/schemas/api/__init__.py`. Не вводите обёртки, если хватает
  существующих типов и скаляров. Внутренние проекции размещайте в
  `core/schemas/projections/`, отдельно от `api/` и Entity. Наследуйте их
  напрямую от `BaseSchema`, импортируйте из `core.schemas`.
- **FAIL:** отдельный класс ошибки только ради текста. Проверяйте новые исключения
  и обработчики: для неверных параметров используйте `ClientError` с безопасным
  пояснением, для отсутствующих объектов — `NotFoundError`. Тестируйте `detail`
  и проброс несвязанных ошибок БД (не подменяйте их на 400).
- Публичные API-схемы импортируйте только из `core.schemas.api` (пакетный
  `__init__`). Нельзя: `from core.schemas.api.<module> import ...`.
- Публичные сервисы импортируйте только из пакета `core.services`. Нельзя:
  `from core.services.<module> import ...`. Внутри пакета — относительные импорты.
- Таблицы/хелперы БД импортируйте только из пакета `models`. Нельзя:
  `from models.<module> import ...`. Внутри `models/` — относительные импорты.
- Базовые сущности и миксины: `Entity`, `TimeStampMixin`, `SoftDeleteMixin` из
  `core.entities`. Используйте PEP 695 generic-синтаксис (`class Foo[E: Entity]`).
- В SQLAlchemy-моделях (Core `Table` на общем `utils.basemodel.metadata` и
  хелперах `uuid_pk`, `timestamp_columns`, `soft_delete_columns`) строковые
  колонки — `String(length)`, не `Text`. Enum-смысл: `StrEnum` в Entity +
  `String(len(max_member))` в таблице; **без** доменных `CheckConstraint` в
  metadata (валидация в Entity). Импортируйте все модули таблиц в `models/__init__.py`,
  чтобы Alembic `env.py` видел `target_metadata`.
- Не объявляйте модульные алиасы вида `MyServiceDep = Annotated[MyService, Depends(...)]`.
  `Annotated[..., Depends(...)]` пишите прямо в параметрах эндпоинта.
- HTTP-методы изменения ресурса — только `POST` и `DELETE`. `PUT`/`PATCH` в
  проекте не используем.
- В путях API используйте индексированный UUID (`<resource>_id`), не имена или slug.
- У каждого репозитория — `Protocol` в `core/protocols/repositories/` (на базе
  `BaseRepositoryProtocol`); DI отдаёт протокол. Реализация наследует
  `AbstractRepository` и получает `AsyncSession` в `__init__`.
- Сервисы зависят только от протоколов (`core.protocols…`), не от классов из
  `repositories.*`, и не обращаются к `.session`/`.commit()`.
- Репозиторий не владеет lifecycle сессии: не создавайте `async_sessionmaker` и
  не открывайте транзакцию как владелец снаружи переданной сессии; commit/rollback
  выполняет `utils.database.get_session`.
- Классы протоколов оканчиваются на `Protocol`, классы сервисов — на `Service`;
  файлы протоколов оканчиваются на `_protocol.py`, файлы сервисов — на `_service.py`
  (кроме `__init__.py`).
- SQL храните в файлах репозиториев, без отдельных helper-модулей запросов (`_queries`).
  Файлы репозиториев именуйте с суффиксом `_repository`; исключение — `abstract_repository.py`.
- Одна сессия на HTTP-запрос: все фабрики репозиториев в `depends/repositories.py`
  принимают `Depends(get_session, scope="function")`: `commit` завершается до отправки
  ответа, а единый scope во всех фабриках не даёт двух сессий на запрос.
  Запрещён отдельный `SessionFactory()` в `depends/`.
- `depends/services.py` — только фабрики сервисов; `depends/repositories.py` —
  только фабрики репозиториев; DI-фабрики утилит/инфраструктурных адаптеров
  группируются в `depends/utils.py`, их протоколы — в пакете `core/protocols/utils/`
  (модули `*_protocol.py`, реэкспорт через `core/protocols/utils/__init__.py`, по
  аналогии с `core/protocols/repositories/`): снаружи пакета импорт только
  `from core.protocols.utils import ...`, внутри — относительные импорты,
  `from core.protocols.utils.<module> import ...` запрещён. Доменные ресурсы
  (Entity, репозитории, их протоколы и сервисы) остаются разделёнными по ресурсу.
- В `.docker-compose/docker-compose.backend.yml` не добавляйте секцию `environment:` —
  все переменные окружения backend описываются в `services/backend/.env`
  (и `.env.example`) и передаются через `env_file`.
- `@asynccontextmanager` и generator-зависимости `Depends` аннотируйте как
  `AsyncGenerator`, не `AsyncIterator`.
- Настройки приложения — только в `settings.py` (`pydantic-settings`). CORS по
  умолчанию разрешает порты frontend (`3400`, `3401` на `localhost`/`127.0.0.1`),
  без `*`.
- В Docker запускайте команды через `uv run --no-sync` (зависимости зафиксированы
  в `uv.lock` на этапе `uv sync --locked --no-dev`).
- Версия Python фиксируется в `services/backend/.python-version` и `pyproject.toml`
  (сейчас `3.15.3`).
- `tests/conftest.py` изолирует unit-тесты от внешней сети, реальных `.env`,
  Sentry и SQLAlchemy engine. Не отключайте эту изоляцию; тесты с реальной БД
  или сервисами помечайте `@pytest.mark.infrastructure`.
- Автоматические архитектурные проверки (`tests/unit/test_model_descriptions.py`,
  `test_models_have_no_check_constraints`, `test_services_depend_on_repository_protocols`)
  обязаны оставаться зелёными.
- Инструменты контроля: `make format` (ruff + `check-format-excludes.sh`),
  `make lint` (mypy + flake8), `make test` (pytest + coverage >=90% всего `src`),
  а также `uv run basedpyright` (режим `standard`).
