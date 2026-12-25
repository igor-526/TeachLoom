# MCP

Прочитайте [ядро пайплайна](../.agents/skills/project-pipeline/SKILL.md),
`## Handoff`, применимые артефакты OpenSpec из `read_scope` и «Итог»
секции Backend. Перед правками проверьте поле `openspec` по ядру пайплайна.
Работайте в выданном scope и дополняйте только `## MCP` в brief.

## Что читать

| Задача | Файл |
|---|---|
| Контракт и запуск MCP | [инструкция MCP](../docs/instructions/mcp.md) |
| Слои и проверки | [backend skill](../.agents/skills/backend/SKILL.md) и [checks](../.agents/skills/backend/checks.md) |
| Реальный вызов MCP | [mcp-smoke](../.agents/skills/mcp-smoke/SKILL.md) |

Роль владеет `services/mcp-service/**`, `.docker-compose/docker-compose.mcp.yml`,
`docs/instructions/mcp.md`, skill `mcp-smoke` и его адаптером Claude. Токен,
постоянные данные и бизнес-правила принадлежат backend. HTTP-клиент в слое
репозиториев обращается к `/api/integrations` и передаёт токен текущего вызова
в заголовке `X-Integration-Token`. Описания инструментов пишите на английском.
У чтения указывайте `readOnlyHint`, у удаления — `destructiveHint` и инструкцию
вызывать инструмент по явной просьбе пользователя.

Отмечайте пункты `tasks.md` только при выданном в `write_scope` праве, иначе
перечислите выполненное в «Итоге». Передайте router результаты команд и smoke из
handoff, включая проверку маскирования секретов, без архивации изменения OpenSpec
и без создания commit и tag. Изменения интеграционного API передавайте владельцу
backend через router.
