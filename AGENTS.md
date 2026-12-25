# Вход для агентов

Перед работой прочитайте `.agents/skills/project-pipeline/SKILL.md` — ядро
проектного контракта, затем назначенную роль `agents/<роль>.md` и `## Handoff`
в brief. Без явно назначенной роли вход — `agents/router.md`. Профильные правила
роль читает по таблице «Что читать» в своём файле, а не целиком.

Проект использует OpenSpec со схемой `spec-driven` (`openspec/config.yaml`)
через общие `openspec-*` skills из `.agents/skills/`. До реализации planner
готовит и проверяет артефакты изменения. Пропуск OpenSpec допустим только
по явной просьбе пользователя для конкретной задачи (например, «пойти напрямую»),
зафиксированной в `## Handoff`.

По операции загрузите `.agents/skills/versioning/SKILL.md`,
`.agents/skills/completion/SKILL.md` или `.agents/skills/smoke/SKILL.md`.
Discovery, ограничения CLI и источники: `docs/instructions/agents.md`.
Переход от planner к исполнителям автономный. Для MCP подключайте
[роль MCP](agents/mcp.md) по handoff. PASS не разрешает завершение или релиз.

Объём проверок задаёт профиль gate (QG-DOCS, QG-LITE, QG-FULL) из handoff, см.
`.agents/skills/quality-gate/profiles.md`. Команды проверок —
[checks](.agents/skills/backend/checks.md), [smoke](docs/instructions/smoke.md).

Для работ UI читайте `.agents/skills/frontend/SKILL.md` и
`docs/instructions/frontend.md`; исполнение остаётся в DAG через backend-роль
с явным write scope.
