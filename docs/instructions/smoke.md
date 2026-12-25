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
docker compose -p teachloom-backend -f .docker-compose/docker-compose.backend.yml --env-file services/backend/.env exec -w /app/src backend-service uv run --no-sync alembic -c alembic.ini current --check-heads
```

## Интеграционный API и MCP

В тестовом экземпляре без активного токена проверьте управление токеном и
`GET /api/integrations/me` по [контракту backend](backend.md#токен-интеграции-преподавателя).
Включённая парольная защита должна давать `401` на выпуск без cookie.
При включённой и отключённой защите запрос к `me` без токена, с одной cookie
или с неверным `X-Integration-Token` должен давать `401`. После выпуска
ожидается `200`; после замены прежний токен сразу даёт `401`, новый — `200`.
Отзовите токен по завершении и проверьте `401` для него и пустой статус
токена. Храните секреты в памяти процесса, выводите только коды и результаты
сравнений. Подключение клиента к MCP проверьте по
[mcp-smoke](../../.agents/skills/mcp-smoke/SKILL.md).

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

При падении `npm run test:e2e` значения cookie и пароля в выводе и в
`services/frontend/test-results/` заменены на `<redacted>`; артефакты прогона с
реальными значениями (например, после ручного включения trace) не пересылайте.

## Подробности занятия в расписании

Из `services/frontend` выполните
`npm run test:e2e -- e2e/schedule.spec.ts e2e/scheduleTemplates.spec.ts`
против портов Compose, определённых выше. Сценарии создают собственные сущности,
проверяют обе формы расписания и удаляют созданные данные.

| Проверка | Ожидание |
|---|---|
| «+» → группа, статус и многострочный комментарий → «Создать» | Правая панель закрывается, ответ `200`, цвет и подсказка сохраняются после перезагрузки |
| Занятия по 15 и 30 минут с комментарием | Время, участник, статус и начало комментария видны в карточке, полный текст виден при наведении |
| Клик по карточке, изменение и «Отмена» | Дата, время и участник доступны для чтения, черновик отбрасывается |
| Снять статус и записать 2047 кодовых точек, включая эмодзи | Клиент принимает ввод, `/details` возвращает `200` и обновлённую карточку |
| Отправить 2048 кодовых точек вместе с изменением статуса | API возвращает `400`, прежние значения сохраняются |
| Сменить статус через ПКМ и перенести занятие | Ответ переноса и повторное открытие содержат сохранённый комментарий |
| Очистить поле и перезагрузить | Карточка без фрагмента и подсказки |

## Проверка presentations-nginx: кэш, heartbeat и пинг

Адрес nginx и имя реального проекта определяются динамически; токены, cookie и
пароль в логи и brief не выводятся. Держите их только в переменных оболочки или
окружения процесса; временные файлы с ними не создавайте.

```sh
PRES_BIND=$(docker compose -p teachloom-infra -f .docker-compose/docker-compose.infra.yml port presentations-nginx 80)
PRES_URL="http://127.0.0.1:${PRES_BIND##*:}"
docker exec teachloom-presentations-nginx nginx -t
curl --max-time 10 -sS -o /dev/null -w 'HTTP %{http_code}\n' "$PRES_URL/_tl/heartbeat.js"
curl --max-time 10 -sS -o /dev/null -w 'HTTP %{http_code}\n' "$PRES_URL/_tl/"
```

Ожидается `200` для `/_tl/heartbeat.js` (без cookie) и `404` для `/_tl`, `/_tl/`.

| Проверка | Ожидание |
|---|---|
| Вход по `?token=` новой ссылки (`POST /projects/{project}/accesses`) | `200`, `Set-Cookie: tl_project_access`, `X-TL-Auth-Cache: BYPASS`, в HTML ровно один `<script src="/_tl/heartbeat.js" defer></script>` непосредственно перед `</html>` |
| `GET /<project>/` с сессией преподавателя для **каждого** проекта `PROJECTS_PATH` | `200`, тег heartbeat ровно один, непосредственно перед `</html>` на всех HTML `PROJECTS_PATH` (`grep -o '_tl/heartbeat.js' \| wc -l` = `1`) |
| Повторный ассет проекта с cookie ссылки | `X-TL-Auth-Cache: MISS`, затем `HIT` |
| `POST /<project>/_tl/ping` с cookie ссылки | `200`, `Set-Cookie: tl_session` |
| Повторный пинг с `tl_session` | `200` без `Set-Cookie`; в `access_sessions` `ping_count = 2` |
| 10 входов по `?token=` без паузы сразу после `POST /projects/{project}/accesses` (новая ссылка на каждый вход) | `200` во всех 10, ни одного `401` |
| Пинг и сразу второй пинг с полученной `tl_session` (10 пар, до серии на `429` или после остывания `limit_req`) | оба `200`, второй без `Set-Cookie`; одна строка `access_sessions` на пару с `ping_count = 2` |
| `GET /<project>/_tl/ping` | `403` |
| 40+ быстрых пингов с одного IP | есть `429` |
| `GET /projects/{project}/access-sessions?from=&to=` с сессией преподавателя | `200` со строкой ссылки |
| То же без сессии преподавателя / неверный период | `401` / `400` |
| `DELETE /project-accesses/{id}` и повтор | `200`, затем `404` |
| `GET /project-accesses/verify` напрямую с cookie отозванной ссылки | `401` |

Запись сессии из настоящего браузера: headless Chromium Playwright из
`services/frontend` (`node -e` с пакетом `playwright`, без новых файлов в
репозитории и без cookie преподавателя) открывает `/<project>/?token=<новая
ссылка>` и остаётся на странице не меньше 65 секунд. Ожидается: `/_tl/heartbeat.js`
загружен с `200` (тег вставлен перед `</html>`), не меньше двух
`POST /<project>/_tl/ping` с ответом `200`, в `access_sessions` для этой ссылки
строка с `ping_count >= 2` и User-Agent `HeadlessChrome`. Токен ссылки
передавайте скрипту через переменную окружения процесса, не через файл, и
отзовите ссылку после проверки.

Проверить сессии в БД (без вывода DSN):

```sh
docker exec teachloom-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "select ping_count from access_sessions order by started_at desc limit 1"'
```
