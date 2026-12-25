from unittest.mock import patch

import pytest
import sentry_sdk
from pydantic import SecretStr
from sentry_sdk.transport import Transport
from starlette.responses import PlainTextResponse
from starlette.testclient import TestClient

from api.http import TokenMiddleware
from settings import Settings
from utils.configure_sentry import configure_sentry
from utils.integration_token import current_token

TOKEN = "noncanonical-secret"
ISSUED_TOKEN = "tl_" + "a" * 43


def test_monitoring_receives_only_sanitized_requests():
    async def downstream(scope, receive, send):
        if scope["type"] == "lifespan":
            return
        assert scope["path"] == "/mcp"
        assert scope["raw_path"] == b"/mcp"
        assert not scope["query_string"]
        assert not {b"authorization", b"x-integration-token", b"cookie"} & dict(scope["headers"]).keys()
        assert current_token.get() == TOKEN
        await PlainTextResponse("ok")(scope, receive, send)

    client = TestClient(TokenMiddleware(downstream))
    assert (
        client.get(
            f"/t/{TOKEN}/mcp?value={TOKEN}",
            headers={"Authorization": f"Bearer {TOKEN}", "X-Integration-Token": TOKEN, "Cookie": f"token={TOKEN}"},
        ).status_code
        == 200
    )


def test_sentry_redacts_events_and_spans():
    settings = Settings(_env_file=None, sentry_enabled=True, sentry_dsn=SecretStr("http://key@localhost/1"))
    with patch("utils.configure_sentry.sentry_sdk.init") as init:
        configure_sentry(object(), settings)

    event = {
        "request": {
            "url": f"http://localhost/t/{ISSUED_TOKEN}/mcp",
            "headers": {"Authorization": "hidden", "X-Integration-Token": "hidden", "Cookie": "hidden"},
        },
        "attributes": {f"key-{TOKEN}": [{"value": TOKEN, "number": 1}]},
    }
    marker = current_token.set(TOKEN)
    try:
        for hook in ("before_send", "before_send_span"):
            safe = init.call_args.kwargs[hook](event, {})
            assert safe["request"]["headers"] == {}
            assert safe["attributes"] == {"key-[token]": [{"value": "[token]", "number": 1}]}
            assert TOKEN not in repr(safe)
            assert ISSUED_TOKEN not in repr(safe)
    finally:
        current_token.reset(marker)


def test_sentry_requires_configuration():
    with pytest.raises(ValueError, match="SENTRY_DSN"):
        configure_sentry(object(), Settings(_env_file=None, sentry_enabled=True, sentry_dsn=SecretStr("")))


def test_sentry_emits_safe_envelopes(monkeypatch):
    envelopes = []

    class RecordingTransport(Transport):
        def capture_envelope(self, envelope):
            envelopes.append(envelope.serialize())

    init = sentry_sdk.init

    def configure_local_transport(**options):
        init(transport=RecordingTransport(), **options)

    monkeypatch.setattr("utils.configure_sentry.sentry_sdk.init", configure_local_transport)

    async def downstream(_scope, _receive, _send):
        raise RuntimeError(f"Backend diagnostic may mention {TOKEN}")

    settings = Settings(
        _env_file=None,
        sentry_enabled=True,
        sentry_dsn=SecretStr("http://key@localhost/1"),
        sentry_traces_sample_rate=1,
    )
    original_client = sentry_sdk.get_client()
    app = TokenMiddleware(configure_sentry(downstream, settings))
    try:
        client = TestClient(app, raise_server_exceptions=False)
        response = client.get(
            f"/t/{TOKEN}/mcp?secret={TOKEN}",
            headers={"Authorization": f"Bearer {TOKEN}", "X-Integration-Token": TOKEN, "Cookie": f"token={TOKEN}"},
        )
        assert response.status_code == 500
        sentry_sdk.flush()
        payload = b"\n".join(envelopes).lower()
        assert b'"type":"event"' in payload
        assert b'"type":"span"' in payload
        assert TOKEN.encode() not in payload
        assert b"authorization" not in payload
        assert b"x-integration-token" not in payload
    finally:
        sentry_sdk.get_client().close()
        sentry_sdk.get_global_scope().set_client(original_client)
