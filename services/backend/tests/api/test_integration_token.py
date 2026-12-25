from datetime import datetime
from hashlib import sha256
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from core.protocols.repositories import IntegrationTokenRepositoryProtocol
from depends.repositories import get_integration_token_repository
from main import app
from settings import auth_settings
from utils.security import hash_password

TOKEN_URL = "/auth/integration-token"
ME_URL = "/api/integrations/me"
PASSWORD = "integration-test-password"
HEADER = "X-Integration-Token"


class TokenStore:
    token_hash: str | None = None
    issued_at: datetime | None = None

    async def get_issued_at(self) -> datetime | None:
        return self.issued_at

    async def get_token_hash(self) -> str | None:
        return self.token_hash

    async def replace(self, token_hash: str, issued_at: datetime) -> None:
        self.token_hash = token_hash
        self.issued_at = issued_at

    async def revoke(self) -> None:
        self.token_hash = None
        self.issued_at = None


@pytest.mark.parametrize("password_enabled", [False, True])
def test_token_lifecycle(monkeypatch: pytest.MonkeyPatch, password_enabled: bool) -> None:
    repository = TokenStore()
    app.dependency_overrides[get_integration_token_repository] = lambda: repository
    monkeypatch.setattr(auth_settings, "cookie_secure", True)
    monkeypatch.setattr(auth_settings, "secret_key", SecretStr("integration-test-secret-key-32-bytes"))
    password_hash = SecretStr(hash_password(PASSWORD, rounds=1000)) if password_enabled else None
    monkeypatch.setattr(auth_settings, "teacher_password_hash", password_hash)
    client = TestClient(app, base_url="https://testserver")

    if password_enabled:
        for method in ("GET", "POST", "DELETE"):
            unauthorized = client.request(method, TOKEN_URL)
            assert unauthorized.status_code == 401
            assert unauthorized.headers["cache-control"] == "no-store"
        assert client.post("/auth/login", json={"password": PASSWORD}).status_code == 200
        assert client.cookies.get("access_token")
    else:
        client.cookies.set("access_token", "unused-cookie")

    absent = client.get(TOKEN_URL)
    assert absent.status_code == 200
    assert absent.headers["cache-control"] == "no-store"
    assert absent.json() == {"configured": False, "issued_at": None}

    issued = client.post(TOKEN_URL)
    assert issued.status_code == 200
    assert issued.headers["cache-control"] == "no-store"
    first_token = issued.json()["token"]
    assert repository.token_hash == sha256(first_token.encode()).hexdigest()
    status = client.get(TOKEN_URL)
    assert status.headers["cache-control"] == "no-store"
    assert status.json() == {"configured": True, "issued_at": issued.json()["issued_at"]}

    no_cookies = TestClient(app)
    for denied in (no_cookies.get(ME_URL), client.get(ME_URL), client.get(ME_URL, headers={HEADER: "wrong"})):
        assert denied.status_code == 401
        assert denied.json() == {"detail": "Недействительный токен интеграции"}
    allowed = no_cookies.get(ME_URL, headers={HEADER: first_token})
    assert allowed.status_code == 200
    assert allowed.headers["cache-control"] == "no-store"
    assert allowed.json() == {"role": "teacher"}

    renewed = client.post(TOKEN_URL)
    assert renewed.status_code == 200
    second_token = renewed.json()["token"]
    assert second_token != first_token
    assert no_cookies.get(ME_URL, headers={HEADER: first_token}).status_code == 401
    assert no_cookies.get(ME_URL, headers={HEADER: second_token}).status_code == 200

    revoked = client.delete(TOKEN_URL)
    assert revoked.status_code == 200
    assert revoked.headers["cache-control"] == "no-store"
    assert revoked.json() == {"status": "ok"}
    assert client.delete(TOKEN_URL).status_code == 200
    assert client.get(TOKEN_URL).json() == {"configured": False, "issued_at": None}
    assert no_cookies.get(ME_URL, headers={HEADER: second_token}).status_code == 401


def test_failed_issue_hides_secret_and_disables_caching() -> None:
    repository = AsyncMock(spec=IntegrationTokenRepositoryProtocol)
    repository.replace.side_effect = RuntimeError("sensitive-error-marker")
    app.dependency_overrides[get_integration_token_repository] = lambda: repository

    failed = TestClient(app, raise_server_exceptions=False).post(TOKEN_URL)

    assert failed.status_code == 500
    assert failed.headers["cache-control"] == "no-store"
    assert failed.json() == {"detail": "На сервере произошла ошибка"}
