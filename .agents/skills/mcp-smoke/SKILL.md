---
name: mcp-smoke
description: Реальный протокольный smoke TeachLoom MCP через официальный клиент Python, проверка токена, ротации, отзыва и журналов.
---

# Smoke MCP

Соберите и запустите backend и MCP на тестовом стенде по [инструкции MCP](../../../docs/instructions/mcp.md).
Полный smoke использует единственный токен экземпляра. Выберите тестовый экземпляр без активного токена.
Скрипт сам выпускает, заменяет и отзывает токен. Пароль вводится без отображения либо читается
из переменной `PLAYWRIGHT_TEACHER_PASSWORD` тестового стенда. Cookie и токены остаются в памяти.

Из корня проекта определите опубликованные порты и запустите клиент:

```sh
API_BIND=$(docker compose -p teachloom-backend -f .docker-compose/docker-compose.backend.yml --env-file services/backend/.env port backend-service 8000)
MCP_BIND=$(docker compose -f .docker-compose/docker-compose.mcp.yml port mcp-service 8000)
uv run --project services/mcp-service .agents/skills/mcp-smoke/scripts/mcp_call.py \
  --api-url "http://127.0.0.1:${API_BIND##*:}" --mcp-url "http://127.0.0.1:${MCP_BIND##*:}"
```

Ожидаются оба `/health` 200 и успешный `initialize → tools/list → tools/call whoami`
по Bearer и по ссылке. Клиент проверяет `readOnlyHint`, ошибку инструмента для неверного
токена, немедленную ротацию и отзыв, состояние токена и журналы обоих контейнеров.
Для проверки событий и span Sentry запустите `uv run pytest tests/test_sentry.py` в
`services/mcp-service`.

Для проверки действующего токена запустите этот же клиент только с `--mcp-url`.
Он запросит токен без отображения. По умолчанию используется Bearer, с `--path-token`
подключение идёт по ссылке. Команда выводит только итог проверки.
