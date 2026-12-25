# Проверки backend и frontend

Объём определяет профиль из `## Handoff` ([профили](../quality-gate/profiles.md)).

## Backend (из `services/backend` или через корневой Makefile)

1. `make format` (ruff + `check-format-excludes.sh`), затем проверить diff: правки
   только в write scope.
2. `make lint` (mypy + flake8).
3. `make test` — изолированные unit/in-process, coverage >=90% всего `src` без omit
   ради процента.
4. `uv run basedpyright` (режим `standard`).
5. По профилю — `make be-build`, при миграции `make be-migrate`, затем `make be`,
   `/health` и [smoke](../smoke/SKILL.md).

## MCP

Из `services/mcp-service` выполните `uv run ruff format --check .`,
`uv run ruff check .`, `uv run basedpyright` и `uv run pytest`. Для QG-FULL
пересоберите сервис в существующей сети по
[инструкции MCP](../../../docs/instructions/mcp.md) и проверьте оба `/health`
и вызовы реального клиента через [mcp-smoke](../mcp-smoke/SKILL.md).

## Frontend (`services/frontend`, только при выданном scope)

`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Затем пересборка
контейнера `make fe-build && make fe` (или `docker compose -p teachloom-frontend -f
.docker-compose/docker-compose.frontend.yml up -d --build`) для ручной проверки UI.

Не объявляйте проверки успешными по одной конфигурации или по чужому сообщению.
