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
def test_student_tools_use_exact_integration_requests(client_factory, name, arguments, method, path, body, response):
    calls = []

    def backend(request):
        calls.append(request)
        assert request.method == method
        assert request.url.path == f"/api/integrations{path}"
        assert dict(request.url.params) == ({"search": arguments["search"]} if "search" in arguments else {})
        assert request.headers["X-Integration-Token"] == TOKEN
        assert (json.loads(request.content) if request.content else None) == body
        return httpx2.Response(200, json=response)

    with client_factory(backend) as client:
        result = rpc(client, "tools/call", params={"name": name, "arguments": arguments}, token=TOKEN).json()["result"]
    assert len(calls) == 1
    assert result["isError"] is False
    assert result["structuredContent"] == ({"result": response} if isinstance(response, list) else response)


def test_student_tool_annotations(client_factory):
    read_only = {
        "whoami",
        "list_students",
        "get_students_tree",
        "get_student",
        "list_student_groups",
        "get_student_group",
    }
    destructive = {"delete_student", "delete_student_group", "remove_student_group_member"}
    writes = {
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
def test_update_student_returns_safe_errors_without_retry(client_factory, caplog, status):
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
            params={
                "name": "update_student",
                "arguments": {"student_id": STUDENT_ID, "payload": {"first_name": "Anna"}},
            },
            token=TOKEN,
        ).json()["result"]
    assert calls == ["POST"]
    assert result["isError"] is True
    expected = "Перед повтором проверьте состояние" if status is None else "Ошибка для [token]"
    assert expected in result["content"][0]["text"]
    assert TOKEN not in caplog.text
