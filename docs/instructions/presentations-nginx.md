# Раздача презентаций (`presentations-nginx`)

Сервис `presentations-nginx` (`nginx:1.27-alpine`) раздаёт статические каталоги презентаций с проверкой прав доступа через `auth_request` на backend TeachLoom. Он описан в `.docker-compose/docker-compose.infra.yml` и запускается вместе с PostgreSQL командой `make infra`.

## Конфигурация

1. Скопируйте `.docker-compose/.env.example` в `.docker-compose/.env` (если файл ещё не создан) и при необходимости укажите:
   - `EXPOSE_PRESENTATIONS_PORT` — локальный порт публикации `presentations-nginx` (по умолчанию `8480`);
   - `PROJECTS_PATH` — путь к каталогу с презентациями на хосте (по умолчанию `/srv/PresentationMaster/output`).
2. **Важно:** значение `PROJECTS_PATH` в `.docker-compose/.env` должно совпадать с `PROJECTS_PATH` в `services/backend/.env`.
3. В `services/backend/.env` задайте:
   - `PRESENTATIONS_BASE_URL` — публичный базовый URL презентаций (для локальной проверки подходит дефолт `http://127.0.0.1:8480`, в production — например `https://slides.example.com`);
   - `TEACHER_TICKET_TTL_SECONDS` — время жизни одноразового тикета входа преподавателя в секундах (по умолчанию `60`, диапазон `10..600`).

> Фронтенд не хранит `PRESENTATIONS_BASE_URL` и не собирает ссылки самостоятельно: при смене URL достаточно обновить `services/backend/.env` и перезапустить backend (`make be`).

## Запуск и порядок старта

```sh
make infra
```

Конфиг `.docker-compose/nginx/presentations.conf` использует динамический DNS-резолвер Docker (`resolver 127.0.0.11 valid=10s ipv6=off`) и переменную `$backend_upstream`, поэтому `presentations-nginx` успешно запускается **до** старта `backend-service`.

Проверить синтаксис конфигурации внутри контейнера:

```sh
docker exec teachloom-presentations-nginx nginx -t
```

## Безопасность и маршрутизация

- Корень `/`, общий `/index.html`, любые файлы `meta.json` и скрытые файлы (`.*`) всегда возвращают `404`.
- Запросы вида `/<project>` перенаправляются (`302`) на `/<project>/` с сохранением query-параметров (`?token=...`).
- `/_auth/teacher` проксирует обмен одноразового тикета на `GET /teacher-entry/exchange` backend, устанавливает host-only cookie `tl_teacher_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, без `Domain`) и перенаправляет на `/<encoded_project_name>/`. При неверном/повторном/истёкшем тикете возвращается `401` со страницей `.docker-compose/nginx/401.html`.
- `/_auth/verify` (внутренний subrequest `auth_request`) вызывает `GET /project-accesses/verify` с заголовком `X-Original-URI` и cookie клиента. При входе ученика по `?token=` возвращается host-only cookie `tl_project_access` с `Path=/<encoded_project_name>/`, чтобы вложенные `css/`, `js/` и `assets/` открывались автоматически и не конфликтовали между проектами.
- Ответы со статикой отдаются с `Cache-Control: private, no-store`.
- При отказе (`401`) отдаётся автономная адаптивная страница `.docker-compose/nginx/401.html` без внешних ресурсов, без технических терминов и без упоминания URL TeachLoom.

## Внешний reverse proxy (production, HTTPS)

В production TeachLoom и презентации размещаются на разных поддоменах одного корневого домена без префикса пути (например, `https://app.example.com` и `https://slides.example.com`).

Пример минимального `server`-блока для внешнего nginx (HTTPS-терминация и сертификаты настраиваются отдельно):

```nginx
server {
    listen 443 ssl http2;
    server_name slides.example.com;

    # ssl_certificate ...;
    # ssl_certificate_key ...;

    location / {
        proxy_pass http://127.0.0.1:8480;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Опциональные настройки

- **Префикс пути:** при необходимости разместить презентации под префиксом (например, `https://example.com/slides/`) укажите его в `PRESENTATIONS_BASE_URL` и настройте `proxy_redirect / /slides/;` и `proxy_cookie_path / /slides/;` на внешнем reverse proxy.
- **Кэширование `auth_request`:** для презентаций с большим числом ассетов (100+ файлов) можно опционально включить короткий `proxy_cache` (10–30 секунд) для `location = /_auth/verify` с ключом по `$request_uri` (без `?token=` или только для запросов без query) и `$http_cookie`. По умолчанию кэширование выключено, чтобы отзыв доступа действовал мгновенно.
