---
name: backend
description: Правила слоёв и кода backend TeachLoom (FastAPI, SQLAlchemy, Pydantic) для роли backend и сверки плана planner. Использовать при любых правках services/backend.
---

# Backend TeachLoom

Исполнитель читает этот файл при любых правках backend. Проверки и сборка —
в [checks](checks.md).

## Слои

- `api` вызывает сервис без бизнес-ветвлений и локального перехвата доменных
  ошибок: ответы формируют обработчики приложения.
- `depends` собирает зависимости, `utils` содержит инфраструктурные адаптеры
  (БД, Sentry, базовые хелперы SQLAlchemy).
- Бизнес-логика только в `core/services`. Entity содержит данные и доменную
  валидацию. Методы, сущности, протоколы и репозитории разделяйте по ресурсу.
- В маршрут внедряйте профильный сервис напрямую, без общего фасада. Зависимость
  одной операции не включайте в сборку остальных.
- Внутренние проекции лежат в `core/schemas/projections/`, наследуют `BaseSchema`,
  импортируются из `core.schemas`. Не размещайте их в `api/` и Entity.
- Новый тип вводите, только если не хватает существующих типов и скаляров.
  Новое исключение — только с отдельной семантикой обработки, не дубль `ClientError`.

## Импорты и именование

- Публичные API-схемы — только из `core.schemas.api`, сервисы — только из
  `core.services`, таблицы и хелперы — только из `models`.
- API-схемы наследуются от `core.schemas.baseschema.BaseSchema`, без бизнес-правил.
- Протоколы оканчиваются на `Protocol`, сервисы — на `Service`; файлы — `_protocol.py`
  и `_service.py` (кроме `__init__.py`). Файлы репозиториев — суффикс `_repository`,
  кроме `abstract_repository.py`. SQL остаётся в репозитории без `_queries` модулей.
- `depends/services.py` — только фабрики сервисов, `depends/repositories.py` —
  только фабрики репозиториев, фабрики утилит — `depends/utils.py`, их протоколы —
  пакет `core/protocols/utils/` (импорт снаружи только `from core.protocols.utils import ...`,
  внутри — относительные).
- У каждого репозитория есть `Protocol` в `core/protocols/repositories/`; сервисы
  зависят только от `core.protocols…`, без `from repositories…`, `.session` и `.commit()`.
- `@asynccontextmanager` и generator-зависимости `Depends` — `AsyncGenerator`.
- В эндпоинтах без модульных алиасов `Annotated[..., Depends(...)]`.
- DI репозиториев — общий `Depends(get_session, scope="function")`: одна сессия на
  запрос, `commit` до отправки ответа; без отдельного `SessionFactory()` в `depends/`.

## HTTP-контракт

Только `GET`/`POST`/`DELETE`, без `PUT`/`PATCH`; пути по UUID. Обработанные ошибки
400/404/500 отдают только строковый `detail` без traceback при любом `DEBUG`,
422 в OpenAPI нет. Успех — 200/202.

## БД

Строковые колонки `String(length)`, не `Text`. Enum — `StrEnum` + `String(len)`.
Доменных `CheckConstraint` в metadata нет. Новые таблицы регистрируются в
`models/__init__.py` и покрываются миграцией Alembic (PostgreSQL 17).

## Конфигурация

Настройки — только в `settings.py` (`pydantic-settings`). CORS по умолчанию —
порты frontend (`3400`, `3401`) на `localhost`/`127.0.0.1`, без `*`. В
`.docker-compose/docker-compose.backend.yml` нет секции `environment:`: переменные
живут в `services/backend/.env` (и `.env.example`) и идут через `env_file`.
В Docker команды запускают через `uv run --no-sync`. Версия Python фиксируется в
`services/backend/.python-version` и `pyproject.toml`.

## Описания моделей Pydantic

Backend и quality_gate проверяют все модели `core/entities` и `core/schemas`, включая
базы, миксины, API и проекции. У каждого класса свой русский docstring о назначении.
Каждое объявляемое поле — через `Field(default=..., description="…")`: для
обязательных `...` даже при `| None`, иначе реальное значение или `default_factory=`.
Не переобъявляйте наследуемые поля. Описание поясняет смысл, единицы, UTC и значение
`None`. Пропуск, голая аннотация, `= None` вне `Field`, позиционный default или
пересказ имени возвращаются на доработку.

## Тесты

`tests/conftest.py` изолирует unit-тесты от сети, реальных `.env`, Sentry и engine
SQLAlchemy. Тесты с реальной БД или сервисами помечайте `@pytest.mark.infrastructure`.
Архитектурные проверки (`test_model_descriptions.py`, `test_models_have_no_check_constraints`,
`test_services_depend_on_repository_protocols`) остаются зелёными.
