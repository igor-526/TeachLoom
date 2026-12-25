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
        (tool,) = listing
        assert tool["name"] == "whoami"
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
