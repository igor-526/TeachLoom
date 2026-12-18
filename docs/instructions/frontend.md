# Frontend TeachLoom

Next.js (App Router, `output: "standalone"`), React 19, TypeScript, Ant Design,
Zod, Vitest и Playwright. Архитектурные правила и слои — в
[frontend skill](../../.agents/skills/frontend/SKILL.md).

## CSR-only

Продуктовый UI работает в режиме CSR: запросы к backend выполняются только из
браузера через `src/api/client.ts` (`apiFetch`) на `NEXT_PUBLIC_API_BASE_URL`.
Server-side `fetch` продуктовых данных и BFF Route Handlers запрещены.

## Dev (локальный запуск)

Порт dev-сервера: **3401**.

```sh
cd services/frontend
cp .env.example .env.local   # при необходимости скорректируйте NEXT_PUBLIC_API_BASE_URL
npm install
npm run dev
```

Или из корня репозитория:

```sh
make fe-dev
```

Приложение откроется на `http://127.0.0.1:3401`.

## API base URL

`NEXT_PUBLIC_API_BASE_URL` вшивается в клиентский бандл Next.js во время
`next build`. По умолчанию в Docker-сборке и `.env.example` используется
`http://127.0.0.1:8400` (опубликованный порт backend на хосте, не DNS-имя
контейнера Docker, так как запросы идут из браузера).

## Compose (Docker)

Порт контейнера: **3400**.

```sh
make fe-build
make fe
```

Или напрямую:

```sh
docker compose -p teachloom-frontend -f .docker-compose/docker-compose.frontend.yml up -d --build
docker compose -p teachloom-frontend -f .docker-compose/docker-compose.frontend.yml port frontend-service 3400
```

Приложение доступно на `http://127.0.0.1:3400`.

## Проверки и unit-тесты

Из `services/frontend`:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## Playwright E2E

E2E-тесты запускаются против живых контейнеров frontend (`:3400`) и backend
(`:8400`).

Одноразовая установка браузера:

```sh
cd services/frontend
npx playwright install chromium
# системные библиотеки Chromium (если отсутствуют):
# sudo npx playwright install-deps chromium
# либо локальный каталог .playwright-syslibs (подхватывается scripts/test-e2e.sh)
```

Запуск тестов:

```sh
npm run test:e2e
```

При необходимости переопределить адреса:

```sh
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3401 PLAYWRIGHT_API_URL=http://127.0.0.1:8400 npm run test:e2e
```
