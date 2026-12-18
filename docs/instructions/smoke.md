# Консольный smoke в тестовой среде

Проверка уже работающего окружения TeachLoom, отдельно от `make test`.
Команды выполняются прямо в терминале из корня проекта без создания временных
скриптов. Нужны Docker Compose и `curl`. Секреты и DSN не выводите в логи и brief.

## Адрес и проверка Backend

```sh
docker compose -p teachloom-backend -f .docker-compose/docker-compose.backend.yml --env-file services/backend/.env ps
API_BIND=$(docker compose -p teachloom-backend -f .docker-compose/docker-compose.backend.yml --env-file services/backend/.env port backend-service 8000)
BASE_URL="http://127.0.0.1:${API_BIND##*:}"
curl --max-time 10 --fail-with-body -sS -w '\nHTTP %{http_code}\n' "$BASE_URL/health"
```

Ожидается `200 {"status":"ok"}` (порт по умолчанию `8400`).

Негативные проверки базового контракта:

```sh
curl --max-time 10 -sS -w '\nHTTP %{http_code}\n' "$BASE_URL/non-existent"
curl --max-time 10 -sS -X PUT -w '\nHTTP %{http_code}\n' "$BASE_URL/health"
```

Ожидается `404 {"detail":"Ресурс не найден"}` и `400 {"detail":"Запрос не может быть выполнен"}`.

## Проверка миграций БД

```sh
docker compose -p teachloom-backend -f .docker-compose/docker-compose.backend.yml --env-file services/backend/.env run --rm backend-migration
```

## Проверка Frontend и E2E

```sh
FE_BIND=$(docker compose -p teachloom-frontend -f .docker-compose/docker-compose.frontend.yml port frontend-service 3400)
FE_URL="http://127.0.0.1:${FE_BIND##*:}"
curl --max-time 10 -sS -o /dev/null -w 'HTTP %{http_code}\n' "$FE_URL/"
```

Ожидается `HTTP 200` (порт по умолчанию `3400`). При наличии браузера Playwright:

```sh
cd services/frontend && npm run test:e2e
```
