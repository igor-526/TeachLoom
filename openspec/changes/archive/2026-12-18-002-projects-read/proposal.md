## Why

Преподавателю нужен каталог готовых занятий без ручного обхода папок PresentationMaster. Сейчас backend не показывает метаданные проектов. По итогам уточнения требований и промежуточного CodeReview нужно упростить контракт до двух маршрутов (без `sources` и без отдельного `/changes`), выровнять нейминг протоколов/сервисов, сгруппировать утилиты и убрать секцию `environment` из backend Compose.

## What Changes

- Добавить отдельные настройки с одним абсолютным путём к `output` и read-only доступ контейнера `backend-service` без секции `environment` (переменные задаются в `services/backend/.env` и `.env.example` через `env_file`).
- Возвращать в `GET /projects` список карточек с полным именем папки без `sources` и `changes`, а в `GET /projects/{project_name}` — полную карточку проекта с `changes` и без `sources`, сохраняя прочие дополнительные поля. Отдельный маршрут `GET /projects/{project_name}/changes` не предоставлять (удалить).
- Читать актуальные `meta.json` без индекса в БД, исключая выход за пределы каталога.
- Привести нейминг и группировку файлов backend к единым правилам: суффиксы `*Protocol` / `*_protocol.py` и `*Service` / `*_service.py`, группировка фабрик утилит в `depends/utils.py` и их протоколов в пакете `core/protocols/utils/` (модули `*_protocol.py`, реэкспорт в `__init__.py`, импорт снаружи из `core.protocols.utils`, по аналогии с `core/protocols/repositories/`).
- Зафиксировать эти систематические правила в агентных инструкциях (`.agents/skills/project-pipeline/SKILL.md`, `agents/backend.md`, `agents/planner.md`, `agents/quality_gate.md`).

## Capabilities

### New Capabilities

- `projects-read`: чтение списка проектов и полной карточки одного проекта (с историей изменений, без материалов `sources`) по имени директории.

### Modified Capabilities

Нет.

## Impact

Два GET-маршрута FastAPI (`GET /projects` и `GET /projects/{project_name}`), настройки, файловый адаптер, сервис, схемы, DI, backend Compose (без `environment`), переименование baseline-файла `base_repository.py` → `base_repository_protocol.py`, тесты, документация и агентные инструкции. Без новых внешних зависимостей, изменений frontend, БД или самих проектов. Исходный файл `docs/tasks/002_projects_read.md` не изменяется.
