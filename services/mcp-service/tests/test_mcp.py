import json
import logging
from concurrent.futures import ThreadPoolExecutor

import anyio
import httpx2
import pytest
from starlette.testclient import TestClient

from main import build_app
from settings import Settings
from utils.integration_token import current_token

TOKEN = "tl_" + "a" * 43
SECOND_TOKEN = "tl_" + "b" * 43
PROTOCOL = "2025-11-25"
STUDENT_ID = "ee0b2aa0-455d-4efb-b0b5-cfb20fbab96d"
GROUP_ID = "3d6e7da7-3432-4805-a30c-7e6cc39c4093"
STUDENT = {"id": STUDENT_ID, "first_name": "Anna", "last_name": "Ivanova", "middle_name": "", "comment": "Note"}
STUDENT_DETAIL = {**STUDENT, "group_ids": [GROUP_ID]}
GROUP = {"id": GROUP_ID, "name": "Group One", "comment": "Group note"}
GROUP_DETAIL = {**GROUP, "student_ids": [STUDENT_ID]}
TREE = [{"group_id": None, "name": "Без группы", "students": [STUDENT]}]
DELETED = {"status": "ok"}
WORKSPACE_ID = "7ad69c8c-695a-43c7-b4cf-47b33ddd48e4"
STATUS_ID = "a005b130-a293-43ec-8d26-07c07b89c98c"
EVENT_ID = "bf99dd4c-54fb-4992-9521-95e5e4ad8650"
WORKSPACE_PATH = f"/calendar-workspaces/{WORKSPACE_ID}/events"
EVENT_PATH = f"/calendar-events/{EVENT_ID}"
WORKSPACE = {"id": WORKSPACE_ID, "name": "Main", "is_main": True}
STATUS = {"id": STATUS_ID, "name": "Done", "color": "green"}
EVENT = {
    "id": EVENT_ID,
    "workspace_id": WORKSPACE_ID,
    "student_id": STUDENT_ID,
    "group_id": None,
    "starts_at": "2027-01-01T20:30:00Z",
    "ends_at": "2027-01-01T21:30:00Z",
    "status_id": STATUS_ID,
    "comment": "One\nTwo",
}
EVENT_CREATE = {
    "student_id": STUDENT_ID,
    "starts_at": "2027-01-01T23:30:00+03:00",
    "ends_at": "2027-01-02T00:30:00+03:00",
    "status_id": STATUS_ID,
    "comment": "One\nTwo",
}


def rpc(client, method, *, params=None, url="/mcp", token=None, extra_headers=None):
    headers = {
        "Accept": "application/json, text/event-stream",
        "MCP-Protocol-Version": PROTOCOL,
        **(extra_headers or {}),
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return client.post(
        url, json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}, headers=headers
    )


@pytest.fixture
def client_factory(monkeypatch):
    monkeypatch.delenv("BACKEND_URL", raising=False)
    monkeypatch.delenv("SENTRY_ENABLED", raising=False)

    def client(backend):
        settings = Settings(_env_file=None, backend_url="http://test-backend")
        return TestClient(build_app(settings, httpx2.MockTransport(backend)), base_url="http://localhost")

    return client


@pytest.mark.parametrize("in_url", [False, True])
def test_stateless_protocol_and_safe_access_logs(client_factory, caplog, in_url):
    async def backend(request):
        assert request.url == "http://test-backend/api/integrations/me"
        assert request.method == "GET"
        assert request.headers["X-Integration-Token"] == TOKEN
        assert "authorization" not in request.headers
        return httpx2.Response(200, json={"role": "teacher"})

    caplog.set_level(logging.INFO)
    kwargs = {"url": f"/t/{TOKEN}/mcp"} if in_url else {"token": TOKEN}
    with client_factory(backend) as client:
        assert client.get("/health").json() == {"status": "ok"}
        initialized = rpc(
            client,
            "initialize",
            params={"protocolVersion": PROTOCOL, "capabilities": {}, "clientInfo": {"name": "test", "version": "1"}},
            **kwargs,
        )
        assert initialized.status_code == 200
        assert initialized.json()["result"]["serverInfo"]["name"] == "TeachLoom"
        assert initialized.headers["content-type"] == "application/json"
        assert "mcp-session-id" not in initialized.headers
        listing = rpc(client, "tools/list", **kwargs).json()["result"]["tools"]
        tool = next(item for item in listing if item["name"] == "whoami")
        assert tool["annotations"]["readOnlyHint"] is True
        result = rpc(client, "tools/call", params={"name": "whoami"}, **kwargs).json()["result"]
        assert result["isError"] is False
        assert result["structuredContent"] == {"role": "teacher"}
    assert all(TOKEN not in record.getMessage() for record in caplog.records if record.name != "httpx2")
    expected = "/t/***/mcp 200" if in_url else "/mcp 200"
    assert any(record.getMessage() == expected for record in caplog.records)
    assert current_token.get() is None


def test_parallel_tools_isolate_tokens(client_factory):
    entered = set()
    together = anyio.Event()

    async def backend(request):
        token = request.headers["X-Integration-Token"]
        entered.add(token)
        if len(entered) == 2:
            together.set()
        with anyio.fail_after(5):
            await together.wait()
        assert current_token.get() == token
        if token == TOKEN:
            return httpx2.Response(200, json={"role": "teacher"})
        return httpx2.Response(401, json={"detail": "Test rejected token"})

    with client_factory(backend) as client, ThreadPoolExecutor(max_workers=2) as workers:
        bearer = workers.submit(rpc, client, "tools/call", params={"name": "whoami"}, token=TOKEN)
        path = workers.submit(rpc, client, "tools/call", params={"name": "whoami"}, url=f"/t/{SECOND_TOKEN}/mcp")
        assert bearer.result().json()["result"]["structuredContent"] == {"role": "teacher"}
        assert path.result().json()["result"]["isError"] is True
    assert entered == {TOKEN, SECOND_TOKEN}


def test_missing_token_and_non_mcp_routes(client_factory, caplog):
    def backend(_request):
        pytest.fail("unexpected backend request")

    caplog.set_level(logging.INFO)
    with client_factory(backend) as client:
        assert rpc(client, "tools/list").status_code == 401
        assert rpc(client, "tools/list", extra_headers={"Authorization": "Basic secret"}).status_code == 401
        assert rpc(client, "tools/list", extra_headers={"X-Integration-Token": TOKEN}).status_code == 401
        assert client.get(f"/t/{TOKEN}/wrong", headers={"Authorization": f"Bearer {TOKEN}"}).status_code == 404
        assert (
            rpc(client, "tools/list", token=TOKEN, extra_headers={"Origin": "https://other.test"}).status_code == 403
        )
    assert all(TOKEN not in record.getMessage() for record in caplog.records if record.name != "httpx2")


def test_backend_detail_is_a_tool_error_and_masks_secret(client_factory, caplog):
    def backend(_request):
        return httpx2.Response(401, json={"detail": f"Токен {TOKEN} недействителен"})

    caplog.set_level(logging.INFO)
    with client_factory(backend) as client:
        result = rpc(client, "tools/call", params={"name": "whoami"}, token=TOKEN).json()["result"]
    assert result["isError"] is True
    assert result["content"][0]["text"].endswith("Токен [token] недействителен")
    assert all(TOKEN not in record.getMessage() for record in caplog.records if record.name != "httpx2")


@pytest.mark.parametrize(
    ("name", "arguments", "method", "path", "body", "response"),
    [
        ("list_calendar_workspaces", {}, "GET", "/calendar-workspaces", None, [WORKSPACE]),
        ("list_calendar_statuses", {}, "GET", "/calendar-statuses", None, [STATUS]),
        (
            "list_calendar_events",
            {"workspace_id": WORKSPACE_ID, "range_start": EVENT_CREATE["starts_at"], "range_end": EVENT["ends_at"]},
            "GET",
            WORKSPACE_PATH,
            None,
            [EVENT],
        ),
        ("get_calendar_event", {"event_id": EVENT_ID}, "GET", EVENT_PATH, None, EVENT),
        (
            "create_calendar_event",
            {"workspace_id": WORKSPACE_ID, "payload": EVENT_CREATE},
            "POST",
            WORKSPACE_PATH,
            EVENT_CREATE,
            EVENT,
        ),
        (
            "update_calendar_event",
            {"event_id": EVENT_ID, "payload": {"group_id": GROUP_ID}},
            "POST",
            EVENT_PATH,
            {"group_id": GROUP_ID},
            {**EVENT, "student_id": None, "group_id": GROUP_ID},
        ),
        (
            "update_calendar_event",
            {"event_id": EVENT_ID, "payload": {"status_id": None}},
            "POST",
            EVENT_PATH,
            {"status_id": None},
            {**EVENT, "status_id": None},
        ),
        (
            "update_calendar_event",
            {"event_id": EVENT_ID, "payload": {"comment": None}},
            "POST",
            EVENT_PATH,
            {"comment": None},
            {**EVENT, "comment": None},
        ),
        (
            "update_calendar_event",
            {"event_id": EVENT_ID, "payload": {"comment": ""}},
            "POST",
            EVENT_PATH,
            {"comment": ""},
            {**EVENT, "comment": None},
        ),
        ("delete_calendar_event", {"event_id": EVENT_ID}, "DELETE", EVENT_PATH, None, DELETED),
        ("list_students", {"search": "ёж А"}, "GET", "/students", None, [STUDENT]),
        ("get_students_tree", {}, "GET", "/students/tree", None, TREE),
        ("get_student", {"student_id": STUDENT_ID}, "GET", f"/students/{STUDENT_ID}", None, STUDENT_DETAIL),
        (
            "create_student",
            {"payload": {"first_name": "Anna"}},
            "POST",
            "/students",
            {"first_name": "Anna"},
            STUDENT_DETAIL,
        ),
        (
            "update_student",
            {"student_id": STUDENT_ID, "payload": {"first_name": "Anna"}},
            "POST",
            f"/students/{STUDENT_ID}",
            {"first_name": "Anna"},
            STUDENT_DETAIL,
        ),
        (
            "update_student",
            {"student_id": STUDENT_ID, "payload": {"group_ids": [], "comment": ""}},
            "POST",
            f"/students/{STUDENT_ID}",
            {"group_ids": [], "comment": ""},
            {**STUDENT_DETAIL, "comment": "", "group_ids": []},
        ),
        ("delete_student", {"student_id": STUDENT_ID}, "DELETE", f"/students/{STUDENT_ID}", None, DELETED),
        ("list_student_groups", {"search": "One"}, "GET", "/student-groups", None, [GROUP]),
        ("get_student_group", {"group_id": GROUP_ID}, "GET", f"/student-groups/{GROUP_ID}", None, GROUP_DETAIL),
        (
            "create_student_group",
            {"payload": {"name": "Group One", "student_ids": [STUDENT_ID]}},
            "POST",
            "/student-groups",
            {"name": "Group One", "student_ids": [STUDENT_ID]},
            GROUP_DETAIL,
        ),
        (
            "update_student_group",
            {"group_id": GROUP_ID, "payload": {"name": "Group One"}},
            "POST",
            f"/student-groups/{GROUP_ID}",
            {"name": "Group One"},
            GROUP_DETAIL,
        ),
        (
            "update_student_group",
            {"group_id": GROUP_ID, "payload": {"student_ids": []}},
            "POST",
            f"/student-groups/{GROUP_ID}",
            {"student_ids": []},
            {**GROUP_DETAIL, "student_ids": []},
        ),
        ("delete_student_group", {"group_id": GROUP_ID}, "DELETE", f"/student-groups/{GROUP_ID}", None, DELETED),
        (
            "add_student_group_member",
            {"student_id": STUDENT_ID, "group_id": GROUP_ID},
            "POST",
            f"/student-groups/{GROUP_ID}/members/{STUDENT_ID}",
            None,
            GROUP_DETAIL,
        ),
        (
            "remove_student_group_member",
            {"student_id": STUDENT_ID, "group_id": GROUP_ID},
            "DELETE",
            f"/student-groups/{GROUP_ID}/members/{STUDENT_ID}",
            None,
            {**GROUP_DETAIL, "student_ids": []},
        ),
    ],
)
def test_tools_use_exact_integration_requests(client_factory, name, arguments, method, path, body, response):
    calls = []

    def backend(request):
        calls.append(request)
        assert request.method == method
        assert request.url.path == f"/api/integrations{path}"
        if name == "list_calendar_events":
            expected_params = {"from": arguments["range_start"], "to": arguments["range_end"]}
        else:
            expected_params = {"search": arguments["search"]} if "search" in arguments else {}
        assert dict(request.url.params) == expected_params
        assert request.headers["X-Integration-Token"] == TOKEN
        assert (json.loads(request.content) if request.content else None) == body
        return httpx2.Response(200, json=response)

    with client_factory(backend) as client:
        result = rpc(client, "tools/call", params={"name": name, "arguments": arguments}, token=TOKEN).json()["result"]
    assert len(calls) == 1
    assert result["isError"] is False
    assert result["structuredContent"] == ({"result": response} if isinstance(response, list) else response)


def test_tool_annotations(client_factory):
    read_only = {
        "whoami",
        "list_calendar_workspaces",
        "list_calendar_statuses",
        "list_calendar_events",
        "get_calendar_event",
        "list_students",
        "get_students_tree",
        "get_student",
        "list_student_groups",
        "get_student_group",
    }
    destructive = {"delete_student", "delete_student_group", "remove_student_group_member", "delete_calendar_event"}
    writes = {
        "create_calendar_event",
        "update_calendar_event",
        "create_student",
        "update_student",
        "create_student_group",
        "update_student_group",
        "add_student_group_member",
    }

    with client_factory(lambda _request: pytest.fail("unexpected backend request")) as client:
        result = rpc(client, "tools/list", token=TOKEN).json()["result"]

    tools = {tool["name"]: tool for tool in result["tools"]}
    assert tools.keys() == read_only | destructive | writes
    for name, tool in tools.items():
        annotations = tool.get("annotations") or {}
        assert tool["description"].isascii()
        assert annotations.get("readOnlyHint", False) is (name in read_only)
        assert annotations.get("destructiveHint", False) is (name in destructive)
        if name in destructive:
            assert "explicit user request" in tool["description"]


@pytest.mark.parametrize(
    "arguments",
    [
        {"student_id": TOKEN, "payload": {"first_name": "Anna"}},
        {"student_id": STUDENT_ID, "payload": {"group_ids": [TOKEN]}},
        {"student_id": STUDENT_ID, "payload": {"group_ids": None}},
        {"student_id": STUDENT_ID, "payload": {"groupd_ids": []}},
    ],
)
def test_update_student_rejects_invalid_arguments(client_factory, arguments, caplog):
    with client_factory(lambda _request: pytest.fail("unexpected backend request")) as client:
        result = rpc(
            client, "tools/call", params={"name": "update_student", "arguments": arguments}, token=TOKEN
        ).json()["result"]
    assert result["isError"] is True
    assert TOKEN not in result["content"][0]["text"]
    assert TOKEN not in caplog.text


@pytest.mark.parametrize("status", [400, 401, 404, 500, None])
@pytest.mark.parametrize(
    ("tool", "arguments"),
    [
        ("update_student", {"student_id": STUDENT_ID, "payload": {"first_name": "Anna"}}),
        ("update_calendar_event", {"event_id": EVENT_ID, "payload": {"comment": "New comment"}}),
    ],
)
def test_update_returns_safe_errors_without_retry(client_factory, caplog, status, tool, arguments):
    calls = []

    def backend(request):
        calls.append(request.method)
        if status is None:
            raise httpx2.ReadTimeout(TOKEN, request=request)
        return httpx2.Response(status, json={"detail": f"Ошибка для {TOKEN}"})

    caplog.set_level(logging.INFO)
    with client_factory(backend) as client:
        result = rpc(
            client,
            "tools/call",
            params={"name": tool, "arguments": arguments},
            token=TOKEN,
        ).json()["result"]
    assert calls == ["POST"]
    assert result["isError"] is True
    expected = "Перед повтором проверьте состояние" if status is None else "Ошибка для [token]"
    assert expected in result["content"][0]["text"]
    assert TOKEN not in caplog.text
