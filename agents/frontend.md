# Frontend

Узкий профиль исполнителя для работ в `services/frontend`.

Прочитайте [общий пайплайн](../.agents/skills/project-pipeline/SKILL.md),
`## Handoff`, применимые артефакты OpenSpec из `read_scope` и
[frontend skill](../.agents/skills/frontend/SKILL.md), затем
[инструкцию запуска и проверок](../docs/instructions/frontend.md). Перед правками
проверьте поле `openspec` по ядру пайплайна. Исполнение идёт
через роль backend с явным write scope handoff. В brief дополняйте только секцию,
указанную router (обычно `## Backend`), а `tasks.md` отмечайте только при праве
в `write_scope`. Оставьте изменение OpenSpec неархивированным и воздержитесь от
создания commit и tag по окончании реализации.
