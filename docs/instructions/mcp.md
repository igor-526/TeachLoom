# MCP-сервис TeachLoom

`services/mcp-service` публикует инструменты на официальном Python SDK MCP через
Streamable HTTP с JSON-ответами, без сессий. Backend владеет данными, правилами
доступа и жизненным циклом токена. MCP на каждый вызов передаёт токен в
`X-Integration-Token` и обращается только к `/api/integrations`.

## Запуск

В корне проекта запустите backend (`make be`) и убедитесь, что миграции применены.
Затем соберите и запустите MCP в сети `teachloom_network`.

```sh
docker compose -f .docker-compose/docker-compose.mcp.yml up -d --build --wait
curl --max-time 10 --fail http://127.0.0.1:8411/health
```

`GET /health` возвращает `200 {"status":"ok"}`. Это проверка самого процесса MCP.
Связь с backend проверяет вызов `whoami`.

Compose публикует сервис на `127.0.0.1:8411`. Порт можно изменить переменной
`MCP_PORT` в окружении команды Compose. Для настройки приложения скопируйте
`services/mcp-service/.env.example` в `services/mcp-service/.env`.

| Переменная | Назначение |
| --- | --- |
| `BACKEND_URL` | Адрес backend. По умолчанию `http://backend-service:8000` внутри Docker-сети |
| `MCP_ALLOWED_HOSTS` | JSON-список допустимых значений Host. По умолчанию loopback и localhost |
| `MCP_ALLOWED_ORIGINS` | JSON-список допустимых значений Origin. По умолчанию пустой список. Клиенты без Origin поддерживаются |
| `SENTRY_ENABLED`, `SENTRY_DSN` | Включение диагностики и адрес проекта Sentry. По умолчанию диагностика выключена |
| `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE` | Окружение, версия и доля трассировок Sentry |

## Подключение клиента

Выпустите токен преподавателя через `POST /auth/integration-token`.
Ответ выпуска единственный раз содержит полный токен. У экземпляра один
бессрочный токен чтения и записи. Перевыпуск и отзыв сразу действуют на все
клиенты. Подробнее в [контракте backend](backend.md#токен-интеграции-преподавателя).

Выберите Streamable HTTP и один способ подключения:

- URL `http://127.0.0.1:8411/mcp` с заголовком `Authorization: Bearer <token>`.
- URL `http://127.0.0.1:8411/t/<token>/mcp` для клиента, который принимает ссылку.

`whoami` проверяет токен через `GET /api/integrations/me` и возвращает
`{"role":"teacher"}`. Инструмент помечен `readOnlyHint`. Недействительный
токен даёт ошибку инструмента с текстом backend. При таймауте записи проверьте
состояние в TeachLoom перед повторным вызовом. MCP автоматически запись не повторяет.

Путь со встроенным токеном в журналах MCP отображается как `/t/***/mcp`.
Храните ссылку как секрет. При публикации за reverse proxy используйте HTTPS,
укажите допустимые Host и Origin, маскируйте исходный путь `/t/*` и секретные
заголовки во всех журналах и диагностике прокси.

## Ученики и группы

Ищите учеников по частям ФИО, а группы по части названия. Если поиск вернул
нескольких учеников с одинаковым ФИО, уточните выбор по комментарию и группам
в карточке. Для операций с существующей карточкой используйте её UUID.

| Инструмент | Аргументы | Результат |
| --- | --- | --- |
| `whoami` | — | Роль преподавателя |
| `list_students` | Необязательный `search` | Список учеников с ФИО, комментариями и UUID |
| `get_students_tree` | Необязательный `search` | Ученики по группам, включая «Без группы» с `group_id: null` |
| `get_student` | `student_id` | Карточка ученика с `group_ids` |
| `create_student` | `payload` с обязательным `first_name` | Новая карточка ученика с UUID и `group_ids` |
| `update_student` | `student_id`, `payload` | Обновлённая карточка ученика с `group_ids` |
| `delete_student` | `student_id` | Мягко удаляет ученика и его членство в группах |
| `list_student_groups` | Необязательный `search` | Список групп с названиями, комментариями и UUID |
| `get_student_group` | `group_id` | Карточка группы с `student_ids` |
| `create_student_group` | `payload` с обязательным `name` | Новая карточка группы с UUID и `student_ids` |
| `update_student_group` | `group_id`, `payload` | Обновлённая карточка группы с `student_ids` |
| `delete_student_group` | `group_id` | Мягко удаляет группу и её членство, сохраняя учеников |
| `add_student_group_member` | `group_id`, `student_id` | Карточка группы после добавления одного ученика |
| `remove_student_group_member` | `group_id`, `student_id` | Карточка группы после исключения одного ученика |

Инструменты списков и дерева возвращают массив в поле `structuredContent.result`.
Для ученика в `payload` доступны `first_name`, `last_name`, `middle_name`, `comment` и
`group_ids`. Для группы доступны `name`, `comment` и `student_ids`.

Для точечной правки передайте только нужные поля. Например, такой вызов
`update_student` сохраняет фамилию, отчество, комментарий и группы.

```json
{
  "student_id": "ee0b2aa0-455d-4efb-b0b5-cfb20fbab96d",
  "payload": {"first_name": "Анна"}
}
```

Пустой текст очищает необязательное поле. Переданный `group_ids` или `student_ids`
заменяет весь набор связей, а `[]` очищает его. Добавление и исключение одного
ученика сохраняют остальные связи. «Без группы» вычисляется автоматически.
Удаление ученика, удаление группы и исключение участника вызывайте по явной просьбе.

## Структура и проверка

В `src/api` находятся транспорт и регистрация инструментов, в `src/core` схемы,
сервисы и протоколы. `src/depends` собирает зависимости, `src/repositories`
обращается к интеграционному API. Описания инструментов пишутся на английском.
Читающие инструменты помечаются `readOnlyHint`, удаляющие получают
`destructiveHint` и указание вызывать их по явной просьбе пользователя.

Локальные проверки из `services/mcp-service`:

```sh
uv run ruff format --check .
uv run ruff check .
uv run basedpyright
uv run pytest
```

После сборки проверьте работу с учениками и группами, ротацию, отзыв и маскирование по
[mcp-smoke](../../.agents/skills/mcp-smoke/SKILL.md).
