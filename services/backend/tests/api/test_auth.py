from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from main import app
from settings import auth_settings, projects_settings, settings
from utils.security import hash_password

TEST_PASSWORD = "super-secret-teacher-password"
TEST_SECRET = "api-test-jwt-secret-key-32-bytes!"
TEST_HASH = hash_password(TEST_PASSWORD, rounds=1_000)


def _configure_auth(
    monkeypatch: pytest.MonkeyPatch,
    *,
    enabled: bool,
    debug: bool = False,
    cookie_secure: bool | None = None,
    projects_dir: Path | None = None,
) -> None:
    monkeypatch.setattr(settings, "debug", debug)
    monkeypatch.setattr(auth_settings, "cookie_secure", cookie_secure)
    if projects_dir is not None:
        monkeypatch.setattr(projects_settings, "path", projects_dir)
    if enabled:
        monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(TEST_HASH))
        monkeypatch.setattr(auth_settings, "secret_key", SecretStr(TEST_SECRET))
    else:
        monkeypatch.setattr(auth_settings, "teacher_password_hash", None)
        monkeypatch.setattr(auth_settings, "secret_key", SecretStr(""))


def test_disabled_auth_mode(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _configure_auth(monkeypatch, enabled=False, projects_dir=tmp_path)
    client = TestClient(app)

    status = client.get("/auth/status")
    assert status.status_code == 200
    assert status.json() == {"enabled": False, "authenticated": True}
    assert status.headers.get("cache-control") == "no-store"

    status_bad_cookie = TestClient(app, cookies={"access_token": "broken"}).get("/auth/status")
    assert status_bad_cookie.status_code == 200
    assert status_bad_cookie.json() == {"enabled": False, "authenticated": True}

    projects = client.get("/projects")
    assert projects.status_code == 200
    assert projects.json() == []

    login = client.post("/auth/login", json={"password": TEST_PASSWORD})
    assert login.status_code == 400
    assert login.json() == {"detail": "Авторизация по паролю отключена"}
    assert "set-cookie" not in login.headers

    refresh = client.post("/auth/refresh")
    assert refresh.status_code == 400
    assert refresh.json() == {"detail": "Авторизация по паролю отключена"}

    logout = client.post("/auth/logout")
    assert logout.status_code == 200
    assert logout.json() == {"status": "ok"}
    assert logout.headers.get("cache-control") == "no-store"
    set_cookies = logout.headers.get_list("set-cookie")
    assert any(cookie.startswith("access_token=") and "Path=/" in cookie for cookie in set_cookies)
    assert any(cookie.startswith("refresh_token=") and "Path=/" in cookie for cookie in set_cookies)


def test_enabled_auth_full_lifecycle(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _configure_auth(monkeypatch, enabled=True, debug=False, projects_dir=tmp_path)
    client = TestClient(app, base_url="https://testserver")

    # Публичные маршруты доступны без cookie.
    assert client.get("/health").status_code == 200
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200

    status_before = client.get("/auth/status")
    assert status_before.status_code == 200
    assert status_before.json() == {"enabled": True, "authenticated": False}
    assert status_before.headers.get("cache-control") == "no-store"
    assert "set-cookie" not in status_before.headers

    blocked_list = client.get("/projects")
    assert blocked_list.status_code == 401
    assert blocked_list.headers.get("cache-control") == "no-store"
    assert set(blocked_list.json()) == {"detail"}
    assert isinstance(blocked_list.json()["detail"], str)

    blocked_detail = client.get("/projects/sample")
    assert blocked_detail.status_code == 401
    assert blocked_detail.headers.get("cache-control") == "no-store"

    login = client.post("/auth/login", json={"password": TEST_PASSWORD})
    assert login.status_code == 200
    assert login.json() == {"status": "ok"}
    assert login.headers.get("cache-control") == "no-store"

    set_cookies = login.headers.get_list("set-cookie")
    access_cookie = next(c for c in set_cookies if c.startswith("access_token="))
    refresh_cookie = next(c for c in set_cookies if c.startswith("refresh_token="))
    for cookie_header in (access_cookie, refresh_cookie):
        assert "HttpOnly" in cookie_header
        assert "SameSite=lax" in cookie_header
        assert "Path=/" in cookie_header
        assert "Secure" in cookie_header
    assert f"Max-Age={15 * 60}" in access_cookie
    assert f"Max-Age={7 * 24 * 60 * 60}" in refresh_cookie

    status_after = client.get("/auth/status")
    assert status_after.status_code == 200
    assert status_after.json() == {"enabled": True, "authenticated": True}

    projects = client.get("/projects")
    assert projects.status_code == 200
    assert projects.json() == []

    refresh = client.post("/auth/refresh")
    assert refresh.status_code == 200
    assert refresh.json() == {"status": "ok"}
    assert refresh.headers.get("cache-control") == "no-store"
    assert len(refresh.headers.get_list("set-cookie")) == 2

    logout = client.post("/auth/logout")
    assert logout.status_code == 200
    assert logout.json() == {"status": "ok"}
    assert logout.headers.get("cache-control") == "no-store"

    after_logout = client.get("/projects")
    assert after_logout.status_code == 401


@pytest.mark.parametrize(
    ("debug", "cookie_secure", "expect_secure"),
    [
        (False, None, True),
        (True, None, False),
        (False, False, False),
        (True, True, True),
    ],
)
def test_cookie_secure_flag_resolution(
    monkeypatch: pytest.MonkeyPatch,
    debug: bool,
    cookie_secure: bool | None,
    expect_secure: bool,
) -> None:
    _configure_auth(monkeypatch, enabled=True, debug=debug, cookie_secure=cookie_secure)
    client = TestClient(app, base_url="https://testserver")

    login = client.post("/auth/login", json={"password": TEST_PASSWORD})
    assert login.status_code == 200
    for header in login.headers.get_list("set-cookie"):
        assert ("Secure" in header) is expect_secure


@pytest.mark.parametrize("debug", [False, True])
def test_enabled_auth_errors_and_no_secret_leak(monkeypatch: pytest.MonkeyPatch, debug: bool) -> None:
    _configure_auth(monkeypatch, enabled=True, debug=debug)
    client = TestClient(app, base_url="https://testserver")

    wrong = client.post("/auth/login", json={"password": "wrong-password-sentinel"})
    assert wrong.status_code == 401
    assert wrong.headers.get("cache-control") == "no-store"
    assert "set-cookie" not in wrong.headers
    assert wrong.json() == {"detail": "Неверный пароль"}
    for secret in ("wrong-password-sentinel", TEST_PASSWORD, TEST_HASH, TEST_SECRET):
        assert secret not in wrong.text

    for invalid_body in ({}, {"password": ""}):
        bad = client.post("/auth/login", json=invalid_body)
        assert bad.status_code == 400
        assert bad.json() == {"detail": "Проверьте параметры запроса"}

    no_refresh = client.post("/auth/refresh")
    assert no_refresh.status_code == 401
    assert no_refresh.headers.get("cache-control") == "no-store"
    assert "set-cookie" not in no_refresh.headers
    assert set(no_refresh.json()) == {"detail"}

    bad_refresh = TestClient(
        app, base_url="https://testserver", cookies={"refresh_token": "tampered-token-sentinel"}
    ).post("/auth/refresh")
    assert bad_refresh.status_code == 401
    assert "tampered-token-sentinel" not in bad_refresh.text
    assert TEST_SECRET not in bad_refresh.text

    # Попытка передать access_token в refresh_token должна отклоняться.
    client.post("/auth/login", json={"password": TEST_PASSWORD})
    access_value = client.cookies.get("access_token")
    refresh_value = client.cookies.get("refresh_token")
    assert access_value and refresh_value

    swap_refresh = TestClient(app, base_url="https://testserver", cookies={"refresh_token": access_value}).post(
        "/auth/refresh"
    )
    assert swap_refresh.status_code == 401

    swap_access = TestClient(app, base_url="https://testserver", cookies={"access_token": refresh_value}).get(
        "/projects"
    )
    assert swap_access.status_code == 401
