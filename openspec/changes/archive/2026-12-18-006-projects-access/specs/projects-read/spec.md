# Spec Delta

## MODIFIED Requirements

### Requirement: Состав карточек и фильтрация полей

`ProjectCard` SHALL содержать канонический `project_name`, `presentation_url` (чистый URL проекта без токена на базе `PRESENTATIONS_BASE_URL`), обязательные строки `name`, `description`, `created_at`, `updated_at` и прочие дополнительные поля без верхнеуровневых `sources` и `changes`. `ProjectDetail` SHALL содержать все поля `ProjectCard` и обязательный массив `changes` объектов `ProjectChange` (`dt`, `description` и дополнительные поля) в исходном порядке, без верхнеуровневого `sources`.

#### Scenario: Вычисляемый presentation_url и перезапись поля из meta.json
- **WHEN** в `meta.json` присутствует собственное поле `presentation_url` либо оно отсутствует
- **THEN** `GET /projects` и `GET /projects/{project_name}` возвращают в `presentation_url` канонический URL `<PRESENTATIONS_BASE_URL>/<encoded_project_name>/` без токена

#### Scenario: Исключение sources без утечки
- **WHEN** в `meta.json` поле `sources` содержит массив, `null`, произвольное невалидное значение или отсутствует
- **THEN** проект успешно читается, а ключ `sources` отсутствует в ответах `GET /projects` и `GET /projects/{project_name}`

#### Scenario: История в GET и её отсутствие в LIST
- **WHEN** в `meta.json` есть массив `changes` с несколькими записями и разными датами
- **THEN** `GET /projects` не содержит ключ `changes`, а `GET /projects/{project_name}` возвращает `changes` в исходном порядке без сортировки и преобразования дат

#### Scenario: Отсутствующая история
- **WHEN** в корректном `meta.json` ключ `changes` отсутствует или равен `[]`
- **THEN** `GET /projects` не содержит ключ `changes`, а `GET /projects/{project_name}` возвращает `changes: []`

#### Scenario: Совпадение ключа идентификатора и вложенные поля
- **WHEN** в метаданных есть собственный `project_name` и дополнительный объект с вложенными ключами `sources` и `changes`
- **THEN** обе операции возвращают в `project_name` полное имя папки, а дополнительный вложенный объект передают без изменений
