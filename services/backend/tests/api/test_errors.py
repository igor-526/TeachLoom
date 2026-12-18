import json

import pytest
from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.testclient import TestClient

from core.exceptions import ClientError, NotFoundError
from main import (
    app,
    client_error_handler,
    not_found_error_handler,
    unexpected_error_handler,
    validation_error_handler,
)

SECRET = "super-secret-value-123"


def _dummy_request() -> Request:
    return Request({"type": "http", "method": "GET", "path": "/", "headers": []})


def test_not_found_and_method_not_allowed() -> None:
    client = TestClient(app)

    missing = client.get(f"/missing/{SECRET}")
    assert missing.status_code == 404
    assert missing.json() == {"detail": "Ресурс не найден"}
    assert SECRET not in missing.text

    wrong_method = client.put("/health")
    assert wrong_method.status_code == 400
    assert wrong_method.json() == {"detail": "Запрос не может быть выполнен"}


@pytest.mark.parametrize(
    ("handler", "exc", "expected_status", "expected_detail"),
    [
        (client_error_handler, ClientError("Некорректное действие"), 400, "Некорректное действие"),
        (not_found_error_handler, NotFoundError("Объект не найден"), 404, "Объект не найден"),
        (validation_error_handler, RequestValidationError([]), 400, "Проверьте параметры запроса"),
        (unexpected_error_handler, RuntimeError(SECRET), 500, "На сервере произошла ошибка"),
    ],
)
async def test_exception_handlers(
    handler,
    exc: Exception,
    expected_status: int,
    expected_detail: str,
) -> None:
    response = await handler(_dummy_request(), exc)
    body = json.loads(bytes(response.body))

    assert response.status_code == expected_status
    assert body == {"detail": expected_detail}
    assert SECRET not in bytes(response.body).decode()


def test_openapi_only_documents_supported_errors() -> None:
    schema = TestClient(app).get("/openapi.json").json()

    for path in schema["paths"].values():
        for operation in path.values():
            errors = {status for status in operation["responses"] if int(status) >= 400}
            assert errors == {"400", "404", "500"}
            for status in errors:
                assert operation["responses"][status]["content"]["application/json"]["schema"] == {
                    "type": "object",
                    "properties": {"detail": {"type": "string"}},
                    "required": ["detail"],
                    "additionalProperties": False,
                }
    assert "ErrorDto" not in schema.get("components", {}).get("schemas", {})
