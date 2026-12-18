# database-migrations Specification

## Purpose

Определяет базовый контракт работы TeachLoom с PostgreSQL и миграциями Alembic: начальную ревизию схемы, управляемый запуск и пропуск миграций, формирование строки подключения и валидацию обязательных настроек.

## Requirements

### Requirement: Начальная пустая ревизия схемы БД
Проект SHALL содержать единственную начальную миграцию Alembic `20261217_0001` без родительской ревизии (`down_revision = None`), не создающую доменных таблиц.

#### Scenario: Применение начальной миграции на чистую БД
- **WHEN** выполняется применение миграций до `head` в пустой базе данных `teachloom`
- **THEN** в таблице `alembic_version` фиксируется версия `20261217_0001`

#### Scenario: Откат начальной миграции
- **WHEN** выполняется откат ревизии `20261217_0001` до `base`
- **THEN** операция завершается без ошибок

### Requirement: Управление применением миграций при запуске
Контейнер миграций SHALL поддерживать как применение всех неприменённых ревизий, так и пропуск выполнения при установке `SKIP_MIGRATIONS=true`.

#### Scenario: Обычный запуск миграций
- **WHEN** запускается `backend-migration` со значением `SKIP_MIGRATIONS=false` или без этой переменной
- **THEN** выполняется обновление схемы до `head` с использованием актуального `database_url` из переменных окружения

#### Scenario: Пропуск миграций по флагу
- **WHEN** запускается `backend-migration` со значением `SKIP_MIGRATIONS=true`
- **THEN** контейнер выводит сообщение о пропуске и завершается с кодом возврата `0` без изменения схемы БД

### Requirement: Конфигурация подключения к БД и валидация Sentry
Настройки backend MUST формировать асинхронный URL подключения PostgreSQL из `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` и `POSTGRES_DB` (с дефолтным именем БД `teachloom`) и требовать `SENTRY_DSN` при включённом Sentry.

#### Scenario: Значения конфигурации по умолчанию
- **WHEN** настройки инициализируются без `.env` и переменных окружения
- **THEN** `app_title` равен `TeachLoom`, `sentry_enabled` равен `false`, а `database_url` указывает на `postgresql+asyncpg://app:app@localhost:5432/teachloom`

#### Scenario: Включённый Sentry без DSN
- **WHEN** задано `SENTRY_ENABLED=true`, а `SENTRY_DSN` пуст
- **THEN** инициализация настроек завершается ошибкой валидации
