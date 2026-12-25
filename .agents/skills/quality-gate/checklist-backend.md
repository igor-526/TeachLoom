# Чеклист backend (FAIL без исключений)

Правила слоёв описаны в [skill backend](../backend/SKILL.md). Gate проверяет их независимо.

1. **Репозитории и протоколы:** у каждого репозитория есть `Protocol`; DI отдаёт
   протокол. Репозиторий не владеет `async_sessionmaker` и не управляет чужой сессией.
   SQL в файле репозитория, суффикс `_repository`.
2. **Сервисы:** импортируют только `core.protocols…`; нет `.session` и `.commit()`.
   Бизнес-логика только в `core/services`.
3. **API-слой:** маршрут = `Depends` + вызов сервиса, без бизнес-`if`. Нет `PUT`/`PATCH`.
   Пути по UUID. `Annotated[..., Depends(...)]` прямо в параметре.
4. **Границы:** каждый ресурс получает свой сервис напрямую. FAIL за смешанный
   сервис, общий фасад, дублирующий модуль функций, лишнюю зависимость маршрута
   и смешение Entity/репозиториев/протоколов/DTO разных ресурсов.
5. **Импорты:** снаружи `core/services/` только `from core.services import ...`,
   снаружи `models/` только `from models import ...`, снаружи `core/protocols/utils/`
   только `from core.protocols.utils import ...`.
6. **Проекции:** определены в `core/schemas/projections/`, наследуют `BaseSchema`,
   без лишних обёрток, импорт из `core.schemas`.
7. **Исключения:** новый класс не дублирует `ClientError` без отдельной обработки;
   `detail` безопасен, чужие ошибки БД не подменяются на 400.
8. **Entity и схемы:** описания моделей Pydantic по [skill backend](../backend/SKILL.md#описания-моделей-pydantic).
9. **Модели БД:** `String(length)`, enum как `StrEnum` + `String(len)`, нет доменных
   `CheckConstraint`, таблицы в `models/__init__.py` и миграции Alembic.
10. **Именование:** `*Protocol`/`*_protocol.py`, `*Service`/`*_service.py`; `AsyncGenerator`
    вместо `AsyncIterator`; `depends/*` содержат только свои фабрики.
11. **Compose backend:** нет секции `environment:`, переменные через `env_file`.
12. **Одна сессия на запрос:** все фабрики репозиториев на `Depends(get_session, scope="function")`.
13. **HTTP-контракт и OpenAPI:** ошибки 400/404/500 только со строковым `detail`,
    без 422 и traceback при любом `DEBUG`.
14. **Frontend (если в scope):** слои из frontend skill, CSR-only, `NEXT_PUBLIC_API_BASE_URL`
    без хардкода, Zod-валидация ответов в feature `services`, пройдены `lint`,
    `typecheck`, `test`, `build`, контейнер пересобран.
