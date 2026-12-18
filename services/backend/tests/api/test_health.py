import pytest
from fastapi.testclient import TestClient

from main import app
from settings import Settings


def test_health() -> None:
    response = TestClient(app).get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_settings_default_cors_origins_include_frontend_ports() -> None:
    origins = Settings().cors_origins

    assert "http://localhost:3401" in origins
    assert "http://127.0.0.1:3401" in origins
    assert "http://localhost:3400" in origins
    assert "http://127.0.0.1:3400" in origins
    assert "*" not in origins


@pytest.mark.parametrize(
    "origin",
    [
        "http://localhost:3401",
        "http://127.0.0.1:3401",
        "http://localhost:3400",
        "http://127.0.0.1:3400",
    ],
)
def test_cors_allows_configured_frontend_origins(origin: str) -> None:
    client = TestClient(app)

    response = client.get("/health", headers={"Origin": origin})
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == origin
    assert response.headers.get("access-control-allow-credentials") == "true"

    preflight = client.options(
        "/health",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
        },
    )
    assert preflight.status_code in {200, 204}
    assert preflight.headers.get("access-control-allow-origin") == origin
    assert preflight.headers.get("access-control-allow-credentials") == "true"


def test_cors_rejects_unknown_origin_without_allow_header() -> None:
    response = TestClient(app).get("/health", headers={"Origin": "https://frontend.example"})

    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers
