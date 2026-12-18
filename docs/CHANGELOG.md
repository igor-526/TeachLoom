# Changelog

## Не выпущено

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
