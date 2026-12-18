# Changelog

## Не выпущено

- Реализован базовый пользовательский интерфейс TeachLoom и экран списка проектов (задача `004_frontend`):
  - в `AppProviders` добавлена локализация Ant Design (`ConfigProvider` с `antd/locale/ru_RU`) поверх `App` с сохранением `NotificationBridge`;
  - в `MainScreenLayout` добавлено левое сворачиваемое главное меню (`Layout.Sider` + `Menu`) с активным по умолчанию пунктом «Проекты», доступной кнопкой сворачивания/разворачивания и сохранением фиксированной верхней шапки «TeachLoom»;
  - добавлен переиспользуемый табличный каркас `TableViewLayout` (`src/ui`) с фиксированной верхней областью действий, заполнением оставшейся высоты экрана, закреплённой шапкой колонок и вертикальной прокруткой только тела таблицы;
  - реализована CSR-фича `src/features/projects/{app,ui,hooks,services}` с DTO-типами в `src/types/api/projects.ts`, валидацией ответов через Zod (`z.looseObject` + `satisfies z.ZodType<Dto>`), отменой запросов и защитой от гонок (`AbortController`), таблицей из трёх колонок («Наименование» — ссылка-заглушка, «Описание» — текст или `—`, «Действия» — активные кнопки-заглушки «Доступы» и «Поделиться» с tooltip) без фильтров/сортировок/пагинации, а также правым `Drawer` шириной `50%` со всей информацией из `GET /projects/{project_name}` (включая `changes` и дополнительные поля);
  - подключён экран проектов на корневом маршруте `/`, добавлены и обновлены unit/интеграционные тесты Vitest и Playwright E2E smoke-тест.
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
