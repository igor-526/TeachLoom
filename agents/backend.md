# Backend

Прочитайте [ядро пайплайна](../.agents/skills/project-pipeline/SKILL.md), затем
`## Handoff`, применимые артефакты OpenSpec из `read_scope` и «Итог»
предыдущих секций brief. Перед правками проверьте поле `openspec` по ядру пайплайна.
При отсутствии готового изменения и исключения верните задачу через router
к planner. Выполняйте узкий scope handoff и дополняйте в brief только `## Backend`.

## Что читать

| Задача | Файл |
|---|---|
| Любые правки backend | [skill backend](../.agents/skills/backend/SKILL.md) |
| Проверки, сборка, smoke по профилю | [checks](../.agents/skills/backend/checks.md) |
| UI (по явной выдаче scope) | [frontend skill](../.agents/skills/frontend/SKILL.md), [инструкция](../docs/instructions/frontend.md) |
| Запуск и API | [инструкция backend](../docs/instructions/backend.md) |
| CHANGELOG и версии | [versioning](../.agents/skills/versioning/SKILL.md) |
| Smoke | [smoke](../.agents/skills/smoke/SKILL.md) |

Объём проверок определяет профиль из handoff. Отмечайте выполненные пункты
`tasks.md` только при явном праве в `write_scope`, иначе перечислите их в «Итоге».
Обновите README, инструкции и CHANGELOG. Передайте router факты, проверки и риски
для gate, оставив изменение OpenSpec неархивированным и без создания commit и tag.
Новые требования возвращает planner, приёмку молча не сокращайте.

Backend владеет жизненным циклом токена, авторизацией и `/api/integrations`.
Если следующим назначен [mcp](mcp.md), укажите в «Итоге» схему ответов,
требуемый заголовок, ошибки, Docker-адрес backend и состояние миграций.
