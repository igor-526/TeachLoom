from datetime import UTC, datetime, timedelta

import jwt
import pytest

from core.exceptions import ClientError, UnauthorizedError
from core.schemas import AuthTokenPair
from core.schemas.api import AuthStatusResponse
from core.services import AuthService
from utils.security import JwtSecurity, hash_password

TEST_SECRET = "service-unit-test-secret-32-bytes"
TEST_PASSWORD = "correct-horse-battery"


@pytest.fixture
def password_hash() -> str:
    return hash_password(TEST_PASSWORD, rounds=1_000)


@pytest.fixture
def security() -> JwtSecurity:
    return JwtSecurity(secret_key=TEST_SECRET)


@pytest.fixture
def enabled_service(security: JwtSecurity, password_hash: str) -> AuthService:
    return AuthService(security=security, password_hash=password_hash)


def test_disabled_service_allows_access_and_rejects_login_refresh() -> None:
    service = AuthService(security=None, password_hash=None)

    assert service.get_status(None) == AuthStatusResponse(enabled=False, authenticated=True)
    assert service.get_status("broken-token") == AuthStatusResponse(enabled=False, authenticated=True)
    service.verify_access(None)
    service.verify_access("broken-token")

    with pytest.raises(ClientError, match="Авторизация по паролю отключена"):
        service.login(TEST_PASSWORD)
    with pytest.raises(ClientError, match="Авторизация по паролю отключена"):
        service.refresh("any")
    with pytest.raises(ClientError, match="Авторизация по паролю отключена"):
        service.issue_presentations_token()
    assert service.verify_presentations_token(None) is True
    assert service.verify_presentations_token("broken") is True


def test_enabled_service_login_status_verify_and_refresh(enabled_service: AuthService, security: JwtSecurity) -> None:
    assert enabled_service.get_status(None) == AuthStatusResponse(enabled=True, authenticated=False)
    assert enabled_service.get_status("invalid") == AuthStatusResponse(enabled=True, authenticated=False)

    tokens = enabled_service.login(TEST_PASSWORD)
    assert isinstance(tokens, AuthTokenPair)
    assert enabled_service.get_status(tokens.access_token) == AuthStatusResponse(enabled=True, authenticated=True)
    assert enabled_service.get_status(tokens.refresh_token) == AuthStatusResponse(enabled=True, authenticated=False)
    enabled_service.verify_access(tokens.access_token)

    refreshed = enabled_service.refresh(tokens.refresh_token)
    assert isinstance(refreshed, AuthTokenPair)
    assert security.decode_token(refreshed.access_token)["token_type"] == "access"
    assert security.decode_token(refreshed.refresh_token)["token_type"] == "refresh"


def test_enabled_service_rejects_wrong_password(enabled_service: AuthService) -> None:
    with pytest.raises(UnauthorizedError, match="Неверный пароль"):
        enabled_service.login("wrong-password")


def test_enabled_service_rejects_invalid_tokens(enabled_service: AuthService, security: JwtSecurity) -> None:
    access = security.create_access_token("teacher")
    refresh = security.create_refresh_token("teacher")
    wrong_sub = security.create_access_token("student")
    expired = jwt.encode(
        {"sub": "teacher", "token_type": "access", "exp": datetime.now(UTC) - timedelta(seconds=5)},
        TEST_SECRET,
        algorithm="HS256",
    )

    for bad_access in (None, "", "broken", refresh, wrong_sub, expired):
        with pytest.raises(UnauthorizedError):
            enabled_service.verify_access(bad_access)

    wrong_sub_refresh = security.create_refresh_token("student")
    for bad_refresh in (None, "", "broken", access, wrong_sub_refresh, expired):
        with pytest.raises(UnauthorizedError):
            enabled_service.refresh(bad_refresh)

    presentations = enabled_service.issue_presentations_token()
    assert enabled_service.verify_presentations_token(presentations) is True
    wrong_sub_pres = security.create_presentations_token("student")
    for bad_pres in (None, "", "broken", access, refresh, wrong_sub_pres, expired):
        assert enabled_service.verify_presentations_token(bad_pres) is False
