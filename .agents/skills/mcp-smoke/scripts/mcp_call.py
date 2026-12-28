"""Smoke TeachLoom через официальный клиент MCP без вывода учётных данных."""

import argparse
import asyncio
import logging
import os
import ssl
import subprocess
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from getpass import getpass
from urllib.parse import quote
from uuid import uuid4

import httpx2
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from mcp_types import TextContent

TOKEN_RESOURCE = "/auth/integration-token"
ME = "/api/integrations/me"
READ_TOOLS = {
    "whoami",
    "list_students",
    "get_students_tree",
    "get_student",
    "list_student_groups",
    "get_student_group",
    "list_calendar_workspaces",
    "list_calendar_statuses",
    "list_calendar_events",
    "get_calendar_event",
}
DELETE_TOOLS = {"delete_student", "delete_student_group", "remove_student_group_member", "delete_calendar_event"}
OTHER_WRITE_TOOLS = {
    "create_student",
    "update_student",
    "create_student_group",
    "update_student_group",
    "add_student_group_member",
    "create_calendar_event",
    "update_calendar_event",
}
# Стенд с самоподписанным сертификатом передаёт свой CA через --ca-file.
VERIFY: ssl.SSLContext | bool = True
CONTAINERS = {"backend": "teachloom-backend-service", "mcp": "teachloom-mcp-service"}


class SmokeError(Exception):
    """Сообщение о проверке без данных запроса и ответа."""


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SmokeError(message)


@asynccontextmanager
async def mcp_connection(base_url: str, token: str, *, in_url: bool = False):
    endpoint = f"/t/{quote(token, safe='')}/mcp" if in_url else "/mcp"
    headers = {} if in_url else {"Authorization": f"Bearer {token}"}
    async with (
        httpx2.AsyncClient(timeout=10, headers=headers, trust_env=False, verify=VERIFY) as http,
        streamable_http_client(f"{base_url.rstrip('/')}{endpoint}", http_client=http) as (read, write),
        ClientSession(read, write) as client,
    ):
        initialized = await client.initialize()
        require(
            initialized.server_info.name == "TeachLoom",
            "initialize вернул другое имя сервера",
        )
        yield client


def check_tool_error(result, detail: str, token: str, name: str) -> None:
    texts = [content.text for content in result.content if isinstance(content, TextContent)]
    require(
        result.is_error and any(detail in text for text in texts),
        f"{name} должен вернуть ошибку с detail backend",
    )
    require(all(token not in text for text in texts), f"{name} раскрыл токен в ошибке")


async def check_mcp(base_url: str, token: str, *, in_url: bool, expected_error: str = "") -> None:
    async with mcp_connection(base_url, token, in_url=in_url) as client:
        tool = next(
            (item for item in (await client.list_tools()).tools if item.name == "whoami"),
            None,
        )
        require(
            bool(
                tool
                and tool.description
                and tool.description.isascii()
                and tool.annotations
                and tool.annotations.read_only_hint
            ),
            "У whoami нет английского описания или readOnlyHint",
        )
        result = await client.call_tool("whoami")
        if expected_error:
            check_tool_error(result, expected_error, token, "whoami")
        else:
            require(
                not result.is_error and result.structured_content == {"role": "teacher"},
                "whoami не подтвердил роль преподавателя",
            )


async def check_students(
    mcp_url: str,
    token: str,
    wrong_token: str,
    unauthorized_detail: str,
    backend: httpx2.Client,
    site_headers: dict[str, str],
) -> None:
    suffix = uuid4().hex
    surname = f"Smoke-{suffix}"
    group_prefix = f"Smoke 018 {suffix}"
    first_group_name, second_group_name = f"{group_prefix} A", f"{group_prefix} B"
    student_paths = set()
    group_paths = set()

    def site(path: str, *, search: str | None = None, status: int = 200):
        response = backend.get(path, headers=site_headers, params={"search": search} if search is not None else None)
        require(response.status_code == status, f"Обычный API должен ответить HTTP {status}")
        return response.json()

    async with mcp_connection(mcp_url, token) as client:
        tools = {tool.name: tool for tool in (await client.list_tools()).tools}
        require(
            tools.keys() == READ_TOOLS | DELETE_TOOLS | OTHER_WRITE_TOOLS, "Список tools/list отличается от инструкции"
        )
        for name, tool in tools.items():
            require(bool(tool.description and tool.description.isascii()), f"Нет английского описания у {name}")
            annotations = tool.annotations
            if name in READ_TOOLS:
                require(bool(annotations and annotations.read_only_hint), f"Нет readOnlyHint у {name}")
            if name in DELETE_TOOLS:
                require(
                    bool(annotations and annotations.destructive_hint and "explicit user request" in tool.description),
                    f"Нет destructiveHint или требования явной просьбы у {name}",
                )

        async def call(tool: str, **arguments):
            result = await client.call_tool(tool, arguments)
            require(not result.is_error and result.structured_content is not None, f"{tool} вернул ошибку")
            return result.structured_content

        async def reject(tool: str, detail: str, **arguments) -> None:
            check_tool_error(await client.call_tool(tool, arguments), detail, token, tool)

        try:
            first = await call(
                "create_student",
                payload={"first_name": "Анна", "last_name": surname, "middle_name": "Ильинична", "comment": "Smoke A"},
            )
            s1 = first["id"]
            first_path = f"/students/{s1}"
            student_paths.add(first_path)
            second = await call(
                "create_student", payload={"first_name": "Вера", "last_name": surname, "comment": "Smoke B"}
            )
            s2 = second["id"]
            second_path = f"/students/{s2}"
            student_paths.add(second_path)
            g1 = (await call("create_student_group", payload={"name": first_group_name}))["id"]
            group1_path = f"/student-groups/{g1}"
            group_paths.add(group1_path)
            g2 = (await call("create_student_group", payload={"name": second_group_name, "comment": "Smoke group B"}))[
                "id"
            ]
            group2_path = f"/student-groups/{g2}"
            group_paths.add(group2_path)

            matches = (await call("list_students", search=surname))["result"]
            require(
                s1 != s2
                and len(matches) == 2
                and {card["id"] for card in matches} == {s1, s2}
                and {card["comment"] for card in matches} == {"Smoke A", "Smoke B"},
                "Поиск учеников не вернул двух разных однофамильцев",
            )
            groups = (await call("list_student_groups", search=group_prefix.lower()))["result"]
            require(
                len(groups) == 2 and {card["id"] for card in groups} == {g1, g2}, "Поиск групп вернул другой состав"
            )
            await check_calendar(client, backend, site_headers, token, s1, g1)
            for group_id in (g1, g2):
                added = await call("add_student_group_member", group_id=group_id, student_id=s1)
                require(added["student_ids"] == [s1], "Участник не добавлен")
            await call("update_student", student_id=s1, payload={"first_name": "Алина"})
            changed = await call("get_student", student_id=s1)
            require(
                changed == site(first_path)
                and {key: value for key, value in changed.items() if key != "group_ids"}
                == {key: value for key, value in (first | {"first_name": "Алина"}).items() if key != "group_ids"}
                and set(changed["group_ids"]) == {g1, g2}
                and site(second_path) == second
                and all(site(path)["student_ids"] == [s1] for path in group_paths),
                "Обычный API показал потерю полей, одной из связей или изменение второго ученика",
            )
            print("Приёмка 1 → два однофамильца и две группы, точечная правка сохраняет поля и обе связи", flush=True)

            await call("update_student", student_id=s1, payload={"group_ids": []})
            require(
                site(first_path)["group_ids"] == [] and all(site(path)["student_ids"] == [] for path in group_paths),
                "Пустой список групп не очистил обе стороны",
            )
            await call("update_student", student_id=s1, payload={"group_ids": [g1, g2]})
            require(
                set(site(first_path)["group_ids"]) == {g1, g2}
                and all(site(path)["student_ids"] == [s1] for path in group_paths),
                "Замена групп ученика не записалась с обеих сторон",
            )
            await call("update_student_group", group_id=g2, payload={"student_ids": [s2]})
            require(
                site(group2_path)["student_ids"] == [s2]
                and site(first_path)["group_ids"] == [g1]
                and site(second_path)["group_ids"] == [g2],
                "Замена участников группы не записалась с обеих сторон",
            )
            await call("update_student_group", group_id=g2, payload={"student_ids": []})
            require(
                site(group2_path)["student_ids"] == [] and site(second_path)["group_ids"] == [],
                "Пустой состав группы не очистил обе стороны",
            )
            await call("update_student_group", group_id=g2, payload={"student_ids": [s1]})
            await call("remove_student_group_member", group_id=g1, student_id=s1)
            renamed = await call("update_student_group", group_id=g2, payload={"name": f"{second_group_name} новая"})
            require(
                site(first_path)["group_ids"] == [g2]
                and site(group1_path)["student_ids"] == []
                and renamed == site(group2_path) == await call("get_student_group", group_id=g2)
                and renamed["name"] == f"{second_group_name} новая"
                and renamed["student_ids"] == [s1]
                and renamed["comment"] == "Smoke group B",
                "Точечное исключение или переименование изменило посторонние данные",
            )

            require(
                await call("delete_student_group", group_id=g2) == {"status": "ok"}, "Удаление группы не подтверждено"
            )
            site(group2_path, status=404)
            tree = (await call("get_students_tree", search=surname))["result"]
            require(tree == site("/students/tree", search=surname), "Дерево MCP отличается от обычного API")
            ungrouped = [section for section in tree if section["group_id"] is None]
            require(
                len(ungrouped) == 1
                and ungrouped[0]["name"] == "Без группы"
                and {card["id"] for card in ungrouped[0]["students"]} == {s1, s2},
                "После удаления группы ученик не появился в «Без группы»",
            )

            await call("add_student_group_member", group_id=g1, student_id=s1)
            before = site(first_path)
            group_before = site(group1_path)
            await reject(
                "update_student",
                "Указаны несуществующие группы",
                student_id=s1,
                payload={"first_name": "Другое имя", "group_ids": [g1, g2]},
            )
            await reject(
                "create_student_group", "Группа с таким наименованием уже есть", payload={"name": first_group_name}
            )
            await reject("update_student_group", "зарезервировано", group_id=g1, payload={"name": "Без группы"})
            async with mcp_connection(mcp_url, wrong_token) as unauthorized:
                result = await unauthorized.call_tool(
                    "update_student", {"student_id": s1, "payload": {"first_name": "Другое имя"}}
                )
                check_tool_error(result, unauthorized_detail, wrong_token, "update_student")
            require(
                site(first_path) == before
                and site(group1_path) == group_before
                and [card["id"] for card in (await call("list_student_groups", search=group_prefix))["result"]]
                == [g1],
                "Отклонённый вызов частично записал данные",
            )

            require(
                await call("delete_student", student_id=s1) == {"status": "ok"}, "Удаление ученика не подтверждено"
            )
            site(first_path, status=404)
            require(
                all(card["id"] != s1 for card in site("/students"))
                and all(
                    card["id"] != s1
                    for section in site("/students/tree", search=surname)
                    for card in section["students"]
                )
                and site(group1_path)["student_ids"] == []
                and site(second_path) == second,
                "Мягкое удаление оставило ученика в активных данных или изменило второго ученика",
            )
            require(
                (await client.call_tool("get_student", {"student_id": s1})).is_error,
                "MCP вернул удалённую карточку",
            )
            print(
                "Приёмка 2 → двусторонняя замена и очистка, точечное исключение, «Без группы» и мягкое удаление",
                flush=True,
            )
            print(
                "Приёмка 3 → удалённый UUID, конфликт, псевдогруппа и неверный токен отклонены без записи", flush=True
            )
        finally:
            deleted = [backend.delete(path, headers=site_headers) for path in sorted(group_paths | student_paths)]
            require(
                all(response.status_code in {200, 404} for response in deleted), "Не удалось удалить тестовые карточки"
            )


async def check_calendar(
    client: ClientSession,
    backend: httpx2.Client,
    site_headers: dict[str, str],
    token: str,
    student_id: str,
    group_id: str,
) -> None:
    suffix = uuid4().hex
    workspace_ids = []
    settings_path = None
    status_id = None

    def site(method: str, path: str, **kwargs):
        response = backend.request(method, path, headers=site_headers, **kwargs)
        require(
            response.status_code == 200,
            "Обычный API календаря должен ответить HTTP 200",
        )
        return response.json()

    async def call(tool: str, **arguments):
        result = await client.call_tool(tool, arguments)
        require(
            not result.is_error and result.structured_content is not None,
            f"{tool} вернул ошибку",
        )
        return result.structured_content

    async def reject(tool: str, detail: str, **arguments) -> None:
        check_tool_error(await client.call_tool(tool, arguments), detail, token, tool)

    async def list_events(workspace_id: str, range_start: str, range_end: str):
        events = (
            await call(
                "list_calendar_events",
                workspace_id=workspace_id,
                range_start=range_start,
                range_end=range_end,
            )
        )["result"]
        require(
            events
            == site(
                "GET",
                f"/calendar-workspaces/{workspace_id}/events",
                params={"from": range_start, "to": range_end},
            ),
            "Выдача занятий MCP отличается от обычного API",
        )
        return events

    async def create_event(workspace_id: str, starts_at: str, ends_at: str, **details):
        return await call(
            "create_calendar_event",
            workspace_id=workspace_id,
            payload={
                "student_id": student_id,
                "starts_at": starts_at,
                "ends_at": ends_at,
                **details,
            },
        )

    try:
        for label in ("A", "B"):
            workspace = site(
                "POST",
                "/calendar-workspaces",
                json={"name": f"Smoke 019 {suffix} {label}"},
            )
            workspace_ids.append(workspace["id"])
        workspaces = (await call("list_calendar_workspaces"))["result"]
        require(
            workspaces == site("GET", "/calendar-workspaces")
            and workspaces[0]["is_main"]
            and set(workspace_ids) <= {workspace["id"] for workspace in workspaces},
            "Справочник MCP отличается от обычного API или не содержит временные воркспейсы",
        )
        source, target = workspace_ids

        settings = site("GET", "/user-settings/calendar-statuses")
        status_name = f"Smoke 019 {suffix}"
        settings_path = f"/user-settings/{settings['id']}/calendar-statuses"
        result = site(
            "POST",
            settings_path,
            json={"name": status_name, "color": settings["palette"][0]["code"]},
        )
        status_id = next(status["id"] for status in result["statuses"] if status["name"] == status_name)
        require(
            (await call("list_calendar_statuses"))["result"] == result["statuses"],
            "Справочник MCP не сохранил порядок настроек и новый статус",
        )

        start, end = "2032-01-03T00:00:00+03:00", "2032-01-04T00:00:00+03:00"
        comment = "Строка 1\nСтрока 2"
        initial = await create_event(
            source,
            "2032-01-02T23:30:00+03:00",
            "2032-01-03T00:30:00+03:00",
            status_id=status_id,
            comment=comment,
        )
        event_id = initial["id"]
        await create_event(source, "2032-01-02T00:00:00+03:00", start)
        await create_event(source, end, "2032-01-04T01:00:00+03:00")
        require(
            initial
            == {
                "id": event_id,
                "workspace_id": source,
                "student_id": student_id,
                "group_id": None,
                "starts_at": "2032-01-02T20:30:00Z",
                "ends_at": "2032-01-02T21:30:00Z",
                "status_id": status_id,
                "comment": comment,
            }
            and await call("get_calendar_event", event_id=event_id) == initial
            and await list_events(source, start, end) == [initial],
            "Неверная карточка после создания или нарушены границы полуинтервала",
        )
        print(
            "Календарь 019, приёмка 1 → полночь, UTC, статус, комментарий и точные границы выдачи",
            flush=True,
        )

        async def update(**payload):
            return await call("update_calendar_event", event_id=event_id, payload=payload)

        moved = initial | {
            "workspace_id": target,
            "student_id": None,
            "group_id": group_id,
            "starts_at": "2032-01-03T09:00:00Z",
            "ends_at": "2032-01-03T10:30:00Z",
        }
        require(
            await update(
                workspace_id=target,
                group_id=group_id,
                starts_at="2032-01-03T12:00:00+03:00",
                ends_at="2032-01-03T13:30:00+03:00",
            )
            == moved
            and await call("get_calendar_event", event_id=event_id) == moved
            and await list_events(source, start, end) == []
            and await list_events(target, start, end) == [moved],
            "Перенос не сохранил UUID, пропущенные поля или прежний воркспейс содержит занятие",
        )
        print(
            "Календарь 019, приёмка 2 → атомарный перенос с заменой ученика группой",
            flush=True,
        )

        long_comment = "я" * 2046 + "🎓"
        require(
            await update(comment=long_comment) == moved | {"comment": long_comment},
            "Потерян длинный комментарий",
        )
        without_status = moved | {"status_id": None, "comment": long_comment}
        require(
            await update(status_id=None) == without_status,
            "Снятие статуса изменило комментарий",
        )
        cleared = without_status | {"comment": None}
        require(await update(comment="") == cleared, "Пустая строка не очистила комментарий")
        student_event = cleared | {"student_id": student_id, "group_id": None}
        require(
            await update(student_id=student_id, comment=comment) == student_event | {"comment": comment}
            and await update(comment=None) == student_event,
            "Обратная смена участника или очистка через null не записалась",
        )

        for fields, detail in (
            ({"status_id": str(uuid4())}, "несуществующий статус"),
            (
                {"student_id": student_id, "group_id": group_id},
                "Укажите ученика или группу",
            ),
            ({"comment": long_comment + "я"}, "2047"),
            ({"ends_at": "2032-01-05T11:00:00Z"}, "24 часов"),
            ({"starts_at": "2032-01-03T09:00:00"}, "часовым поясом"),
        ):
            await reject(
                "update_calendar_event",
                detail,
                event_id=event_id,
                payload={"workspace_id": source, **fields},
            )
            require(
                await call("get_calendar_event", event_id=event_id) == student_event
                and await list_events(target, start, end) == [student_event]
                and await list_events(source, start, end) == [],
                "Отклонённая правка частично записала данные",
            )
        for range_start, range_end, detail in (
            (start, "2032-03-04T00:00:00+03:00", "42 суток"),
            ("2032-01-03T00:00:00", end, "часовым поясом"),
        ):
            await reject(
                "list_calendar_events",
                detail,
                workspace_id=target,
                range_start=range_start,
                range_end=range_end,
            )
        print("Календарь 019, приёмка 3 → очистка, лимиты и атомарные отказы", flush=True)

        require(
            await call("delete_calendar_event", event_id=event_id) == {"status": "ok"},
            "Нет подтверждения удаления",
        )
        require(
            await list_events(target, start, end) == [],
            "Удалённое занятие осталось в расписании",
        )
        await reject("get_calendar_event", "Занятие не найдено", event_id=event_id)
        print(
            "Календарь 019, приёмка 4 → мягкое удаление подтвердили MCP и обычный API",
            flush=True,
        )
    finally:
        deleted = [
            backend.delete(f"/calendar-workspaces/{workspace_id}", headers=site_headers)
            for workspace_id in workspace_ids
        ]
        if settings_path is not None and status_id is not None:
            deleted.append(
                backend.post(
                    f"{settings_path}/remove",
                    headers=site_headers,
                    json={"id": status_id},
                )
            )
        require(
            all(response.status_code == 200 for response in deleted),
            "Не удалось убрать данные smoke календаря",
        )


def teacher_session(http: httpx2.Client) -> str:
    status = http.get("/auth/status")
    require(status.status_code == 200, "Не удалось проверить парольную защиту")
    if not status.json()["enabled"]:
        return ""
    for method in ("GET", "POST", "DELETE"):
        require(
            http.request(method, TOKEN_RESOURCE).status_code == 401,
            "Запрос без сессии должен получить 401",
        )
    password = os.environ.get("PLAYWRIGHT_TEACHER_PASSWORD") or getpass("Пароль преподавателя тестового стенда: ")
    login = http.post("/auth/login", json={"password": password})
    require(login.status_code == 200, "Пароль тестового стенда отклонён")
    cookie = "; ".join(f"{name}={value}" for name, value in login.cookies.items())
    require(bool(cookie), "Сервер не выдал сессию преподавателя")
    return cookie


def check_logs(since: str, secrets: list[str]) -> None:
    for container in CONTAINERS.values():
        result = subprocess.run(
            ["docker", "logs", "--since", since, container],
            capture_output=True,
            timeout=15,
            check=False,
        )
        require(result.returncode == 0, f"Не удалось проверить логи {container}")
        logs = result.stdout + result.stderr
        require(
            not any(secret.encode() in logs for secret in secrets),
            f"Секрет обнаружен в логах {container}",
        )
        if container == CONTAINERS["mcp"]:
            require(
                b"/t/***/mcp" in logs,
                "В журналах MCP нет маскированного пути подключения",
            )


async def lifecycle(api_url: str, mcp_url: str) -> None:
    since = datetime.now(UTC).isoformat()
    secrets = []
    wrong_token = "invalid-teachloom-smoke-token"
    for url in (api_url, mcp_url):
        health = httpx2.get(f"{url.rstrip('/')}/health", timeout=10, trust_env=False, verify=VERIFY)
        require(
            health.status_code == 200 and health.json() == {"status": "ok"},
            "Один из /health недоступен",
        )
    print("Backend и MCP /health → 200", flush=True)

    with httpx2.Client(base_url=api_url, timeout=10, trust_env=False, verify=VERIFY) as backend:
        cookie = teacher_session(backend)
        site_headers = {"Cookie": cookie} if cookie else {}
        backend.cookies.clear()
        status = backend.get(TOKEN_RESOURCE, headers=site_headers)
        require(status.status_code == 200, "Не удалось проверить наличие токена")
        require(
            status.json() == {"configured": False, "issued_at": None},
            "Для smoke нужен тестовый стенд без токена",
        )

        def me(token: str) -> httpx2.Response:
            return backend.get(ME, headers={"X-Integration-Token": token})

        for request in (
            backend.get(ME),
            backend.get(ME, headers=site_headers),
            me(wrong_token),
        ):
            require(
                request.status_code == 401,
                "Интеграционный API принял запрос без действующего токена",
            )
        detail = me(wrong_token).json()["detail"]
        require(
            isinstance(detail, str) and bool(detail),
            "Backend должен возвращать строковый detail",
        )

        def issue() -> str:
            response = backend.post(TOKEN_RESOURCE, headers=site_headers)
            require(response.status_code == 200, "Выпуск токена завершился ошибкой")
            data = response.json()
            token = data["token"]
            secrets.append(token)
            require(
                response.headers.get("Cache-Control") == "no-store",
                "Ответ выпуска должен иметь no-store",
            )
            status = backend.get(TOKEN_RESOURCE, headers=site_headers)
            require(
                status.status_code == 200
                and status.json() == {"configured": True, "issued_at": data["issued_at"]}
                and status.headers.get("Cache-Control") == "no-store",
                "GET не вернул безопасный статус токена и дату выпуска",
            )
            require(me(token).status_code == 200, "Backend не принял выпущенный токен")
            return token

        try:
            first = issue()
            for in_url in (False, True):
                await check_mcp(mcp_url, first, in_url=in_url)
                await check_mcp(mcp_url, wrong_token, in_url=in_url, expected_error=detail)
            print(
                "initialize, tools/list, whoami → Bearer и URL прошли, неверный токен отклонён",
                flush=True,
            )
            await check_students(mcp_url, first, wrong_token, detail, backend, site_headers)

            second = issue()
            require(
                first != second and me(first).status_code == 401,
                "Backend сохранил прежний токен после замены",
            )
            for in_url in (False, True):
                await check_mcp(mcp_url, first, in_url=in_url, expected_error=detail)
                await check_mcp(mcp_url, second, in_url=in_url)
            print(
                "Ротация → старый токен отклонён, новый действует без рестарта",
                flush=True,
            )
        finally:
            revoked = backend.delete(TOKEN_RESOURCE, headers=site_headers)
            require(
                revoked.status_code == 200 and revoked.headers.get("Cache-Control") == "no-store",
                "Не удалось отозвать тестовый токен",
            )

        status = backend.get(TOKEN_RESOURCE, headers=site_headers)
        require(
            status.status_code == 200 and status.json() == {"configured": False, "issued_at": None},
            "После отзыва статус токена должен быть пустым",
        )
        require(me(second).status_code == 401, "Backend принял отозванный токен")
        for in_url in (False, True):
            await check_mcp(mcp_url, second, in_url=in_url, expected_error=detail)
        print("Отзыв → backend и MCP отклонили токен", flush=True)

    cookie_values = [item.partition("=")[2] for item in cookie.split("; ")] if cookie else []
    check_logs(since, [*secrets, wrong_token, *cookie_values])
    print(
        "В логах обоих контейнеров нет использованных токенов, путь MCP замаскирован",
        flush=True,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api-url", help="Базовый URL backend для полного smoke")
    parser.add_argument("--mcp-url", required=True, help="Базовый URL MCP без /mcp")
    parser.add_argument(
        "--path-token",
        action="store_true",
        help="При проверке действующего токена подключиться по URL",
    )
    parser.add_argument("--ca-file", help="PEM-сертификат CA для HTTPS-стенда с собственным сертификатом")
    parser.add_argument(
        "--backend-container", default=CONTAINERS["backend"], help="Контейнер backend для проверки логов"
    )
    parser.add_argument("--mcp-container", default=CONTAINERS["mcp"], help="Контейнер MCP для проверки логов")
    args = parser.parse_args()
    global VERIFY
    if args.ca_file:
        VERIFY = ssl.create_default_context(cafile=args.ca_file)
    CONTAINERS.update(backend=args.backend_container, mcp=args.mcp_container)
    # Исключения SDK клиента и HTTP-журналы могут содержать ссылку с токеном.
    logging.disable()
    try:
        with asyncio.Runner() as runner:
            if args.api_url:
                runner.run(lifecycle(args.api_url, args.mcp_url))
            else:
                runner.run(
                    check_mcp(
                        args.mcp_url,
                        getpass("Токен интеграции: "),
                        in_url=args.path_token,
                    )
                )
                print("initialize, tools/list, whoami → роль teacher")
    except SmokeError as exc:
        parser.exit(1, f"Smoke: {exc}\n")
    except (Exception, KeyboardInterrupt) as exc:
        parser.exit(1, f"Smoke завершился с ошибкой {type(exc).__name__}\n")


if __name__ == "__main__":
    main()
