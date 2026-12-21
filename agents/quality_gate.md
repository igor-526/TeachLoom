# Quality_gate

Прочитайте [общий пайплайн](../.agents/skills/project-pipeline/SKILL.md),
выполняйте раздел Quality_gate. Проверяйте факты, код, diff, тесты и живую
среду независимо от отчёта исполнителя. В brief дополняйте только
`## Quality_gate`; для каждого дефекта укажите файл/команду, наблюдаемое,
ожидаемое и владельца. Не исправляйте продукт сами, не архивируйте change и не
создавайте commit/tag.

## Обязательный контроль слоёв (FAIL без исключений)

1. **Репозитории и протоколы:** у каждого репозитория есть `Protocol` в
   `core/protocols/repositories/`; DI отдаёт протокол. Репозиторий не владеет
   `async_sessionmaker` и не управляет `commit`/`rollback` чужой сессии.
   SQL находится в файле репозитория (нет отдельных `_queries` модулей).
   Файлы репозиториев имеют суффикс `_repository`, кроме `abstract_repository.py`.
2. **Сервисы:** импортируют только `core.protocols…`, не `repositories.*`;
   нет обращений к `.session` и `.commit()`. Бизнес-логика только в `core/services`.
3. **API-слой:** тонкие маршруты = `Depends` + вызов сервиса; без бизнес-`if` и
   локального перехвата доменных ошибок. Нет `PUT`/`PATCH`. Пути по UUID.
   `Annotated[..., Depends(...)]` указывается прямо в параметре функции, без
   модульных алиасов.
3a. **Границы сервисов и DI:** каждый ресурс получает свой сервис напрямую.
   **FAIL** за смешанный сервис, общий фасад, дублирующий модуль функций или
   лишнюю зависимость маршрута, а также за смешение Entity/репозиториев/протоколов
   разных ресурсов.
4. **API-схемы:** только из `core.schemas.api`, наследование от `BaseSchema`;
   без доменной валидации в схемах. **FAIL** за смешение DTO разных ресурсов
   в одном модуле.
4a. **Импорты сервисов:** снаружи `core/services/` только `from core.services import ...`;
   нельзя `from core.services.<module> import ...`.
4b. **Импорты models:** снаружи `models/` только `from models import ...`;
   нельзя `from models.<module> import ...`.
4c. **Проекции:** проверить определения, экспорты и импорты строк выборок и
   агрегатов. **FAIL** за лишние обёртки или внутреннюю проекцию вне
   `core/schemas/projections/`, в том числе в `api/` или Entity. Проекции
   наследуют `BaseSchema` напрямую, потребители импортируют их из `core.schemas`.
4d. **Исключения:** сопоставить новые классы с обработчиками. **FAIL**, если
   тип дублирует `ClientError` без отдельной семантики обработки. Проверить
   тестами понятный безопасный `detail` и отсутствие подмены других ошибок БД на 400.
5. **Entity и схемы:** проверять [описания моделей Pydantic](../.agents/skills/project-pipeline/SKILL.md#описания-моделей-pydantic),
   включая проекции. В Entity только данные и доменная валидация, ошибки наружу
   через сервис.
6. **Модели БД:** строковые колонки `String(length)`, не `Text`; enum как
   `StrEnum` + `String(len)`; нет доменных `CheckConstraint` в metadata.
   Новые таблицы зарегистрированы в `models/__init__.py` и покрыты миграцией Alembic.
7. **Async CM:** `@asynccontextmanager` / `Depends`-generators → `AsyncGenerator`,
   не `AsyncIterator`.
8. **depends и группировка утилит:** `depends/services.py` — только фабрики сервисов;
   `depends/repositories.py` — только фабрики репозиториев; DI-фабрики утилит и
   инфраструктурных адаптеров группируются в `depends/utils.py`, а их протоколы —
   в пакете `core/protocols/utils/` (модули `*_protocol.py`, реэкспорт через
   `core/protocols/utils/__init__.py`, по аналогии с `core/protocols/repositories/`):
   снаружи пакета импорт только `from core.protocols.utils import ...`, внутри —
   относительные импорты, `from core.protocols.utils.<module> import ...` запрещён.
   Доменные ресурсы (Entity, репозитории, их протоколы и сервисы) остаются
   разделёнными по ресурсу.
8a. **Нейминг протоколов и сервисов:** классы протоколов оканчиваются на `Protocol`,
    классы сервисов — на `Service`; файлы протоколов — на `_protocol.py`, файлы
    сервисов — на `_service.py` (кроме `__init__.py`).
8b. **Backend Docker Compose:** в `.docker-compose/docker-compose.backend.yml`
    отсутствует секция `environment:` — все переменные окружения backend описываются
    в `services/backend/.env` (и `.env.example`) и передаются через `env_file`.
9. **Одна сессия на HTTP-запрос:** DI репозиториев только через
   `Depends(get_session, scope="function")` во всех фабриках (`commit` до отправки
   ответа; смешение scope даёт две сессии); нет отдельного `SessionFactory()`
   в `depends/` рядом с `get_session`.
10. **HTTP-контракт и OpenAPI:** обработанные ошибки 400/404/500 содержат только
    строковый `detail` без traceback при любом `DEBUG`; без 422 в OpenAPI.
11. **Frontend (если в scope):** соблюдены слои из `frontend` skill, CSR-only
    (нет server-side fetch продуктовых данных), `NEXT_PUBLIC_API_BASE_URL` без
    хардкода, Zod-валидация ответов в feature `services`, пройдены `lint`,
    `typecheck`, `test`, `build`, пересобран docker-контейнер.

Нарушение любого пункта — **FAIL** с адресом файла/символа, даже если тесты
зелёные.
