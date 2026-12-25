import httpx2
import pytest

from core.exceptions import IntegrationError
from repositories.integration_client import IntegrationClient
from repositories.whoami_repository import WhoamiRepository

TOKEN = "test-secret"


@pytest.mark.parametrize("method", ["GET", "POST", "DELETE"])
async def test_timeout_does_not_retry_or_expose_token(method, caplog):
    calls = []

    def backend(request):
        calls.append(request.method)
        raise httpx2.ReadTimeout(TOKEN, request=request)

    message = "Истекло время ожидания" if method == "GET" else "Перед повтором проверьте состояние"
    async with httpx2.AsyncClient(base_url="http://test-backend", transport=httpx2.MockTransport(backend)) as client:
        with pytest.raises(IntegrationError, match=message) as exc:
            await IntegrationClient(client)._send(method, "me", TOKEN)
    assert calls == [method]
    assert TOKEN not in str(exc.value)
    assert TOKEN not in caplog.text


@pytest.mark.parametrize(
    ("status", "body", "message"),
    [
        (503, b"internal response", "HTTP 503"),
        (400, b'{"detail":["unexpected"]}', "HTTP 400"),
        (200, b'{"role":"wrong"}', "неожиданный формат"),
        (400, b'{"detail":"message from backend"}', "message from backend"),
    ],
)
async def test_unexpected_backend_responses(status, body, message):
    def backend(_request):
        return httpx2.Response(status, content=body)

    async with httpx2.AsyncClient(base_url="http://test-backend", transport=httpx2.MockTransport(backend)) as client:
        with pytest.raises(IntegrationError, match=message):
            await WhoamiRepository(client).me(TOKEN)


async def test_transport_error_reports_no_request_data(caplog):
    def backend(request):
        raise httpx2.ConnectError(TOKEN, request=request)

    async with httpx2.AsyncClient(base_url="http://test-backend", transport=httpx2.MockTransport(backend)) as client:
        with pytest.raises(IntegrationError, match="временно недоступен"):
            await WhoamiRepository(client).me(TOKEN)
    assert TOKEN not in caplog.text
