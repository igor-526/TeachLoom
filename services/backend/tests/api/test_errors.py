import json

import pytest
from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.testclient import TestClient

from core.exceptions import ClientError, NotFoundError, UnauthorizedError
from main import (
    app,
    client_error_handler,
    not_found_error_handler,
    unauthorized_error_handler,
    unexpected_error_handler,
    validation_error_handler,
)

SECRET = "super-secret-value-123"
OPERATIONS_WITH_401 = {
    ("get", "/auth/integration-token"),
    ("post", "/auth/integration-token"),
    ("delete", "/auth/integration-token"),
    ("get", "/api/integrations/me"),
    ("get", "/api/integrations/students"),
    ("post", "/api/integrations/students"),
    ("get", "/api/integrations/students/tree"),
    ("get", "/api/integrations/students/{student_id}"),
    ("post", "/api/integrations/students/{student_id}"),
    ("delete", "/api/integrations/students/{student_id}"),
    ("get", "/api/integrations/student-groups"),
    ("post", "/api/integrations/student-groups"),
    ("get", "/api/integrations/student-groups/{group_id}"),
    ("post", "/api/integrations/student-groups/{group_id}"),
    ("delete", "/api/integrations/student-groups/{group_id}"),
    ("post", "/api/integrations/student-groups/{group_id}/members/{student_id}"),
    ("delete", "/api/integrations/student-groups/{group_id}/members/{student_id}"),
    ("get", "/api/integrations/calendar-workspaces"),
    ("get", "/api/integrations/calendar-statuses"),
    ("get", "/api/integrations/calendar-workspaces/{workspace_id}/events"),
    ("post", "/api/integrations/calendar-workspaces/{workspace_id}/events"),
    ("get", "/api/integrations/calendar-events/{event_id}"),
    ("post", "/api/integrations/calendar-events/{event_id}"),
    ("delete", "/api/integrations/calendar-events/{event_id}"),
    ("post", "/auth/login"),
    ("post", "/auth/refresh"),
    ("get", "/projects"),
    ("get", "/projects/{project_name}"),
    ("get", "/projects/{project_name}/accesses"),
    ("post", "/projects/{project_name}/accesses"),
    ("delete", "/project-accesses/{access_id}"),
    ("get", "/project-accesses/verify"),
    ("post", "/projects/{project_name}/teacher-entry"),
    ("get", "/teacher-entry/exchange"),
    ("post", "/access-sessions/ping"),
    ("get", "/projects/{project_name}/access-sessions"),
    ("get", "/folders"),
    ("post", "/folders"),
    ("post", "/folders/actions"),
    ("get", "/folders/{folder_id}"),
    ("post", "/folders/{folder_id}"),
    ("get", "/students"),
    ("post", "/students"),
    ("get", "/students/tree"),
    ("get", "/students/{student_id}"),
    ("post", "/students/{student_id}"),
    ("delete", "/students/{student_id}"),
    ("get", "/student-groups"),
    ("post", "/student-groups"),
    ("get", "/student-groups/{group_id}"),
    ("post", "/student-groups/{group_id}"),
    ("delete", "/student-groups/{group_id}"),
    ("get", "/calendar-workspaces"),
    ("post", "/calendar-workspaces"),
    ("post", "/calendar-workspaces/{workspace_id}"),
    ("delete", "/calendar-workspaces/{workspace_id}"),
    ("get", "/calendar-workspaces/{workspace_id}/events"),
    ("post", "/calendar-workspaces/{workspace_id}/events"),
    ("post", "/calendar-events/{event_id}/time"),
    ("post", "/calendar-events/{event_id}/status"),
    ("post", "/calendar-events/{event_id}/details"),
    ("get", "/user-settings/calendar-statuses"),
    ("post", "/user-settings/{setting_id}/calendar-statuses"),
    ("post", "/user-settings/{setting_id}/calendar-statuses/order"),
    ("post", "/user-settings/{setting_id}/calendar-statuses/remove"),
    ("delete", "/calendar-events/{event_id}"),
    ("get", "/calendar-templates"),
    ("post", "/calendar-templates"),
    ("post", "/calendar-templates/{template_id}"),
    ("delete", "/calendar-templates/{template_id}"),
    ("post", "/calendar-templates/{template_id}/apply"),
    ("get", "/calendar-templates/{template_id}/weeks"),
    ("post", "/calendar-templates/{template_id}/weeks"),
    ("post", "/calendar-template-weeks/{week_id}/duplicate"),
    ("post", "/calendar-template-weeks/{week_id}/clear"),
    ("post", "/calendar-template-weeks/{week_id}/swap"),
    ("delete", "/calendar-template-weeks/{week_id}"),
    ("get", "/calendar-template-weeks/{week_id}/events"),
    ("post", "/calendar-template-weeks/{week_id}/events"),
    ("post", "/calendar-template-events/{event_id}/time"),
    ("delete", "/calendar-template-events/{event_id}"),
}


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
        (unauthorized_error_handler, UnauthorizedError("Требуется авторизация"), 401, "Требуется авторизация"),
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
    if expected_status == 401:
        assert response.headers.get("cache-control") == "no-store"


def test_openapi_only_documents_supported_errors() -> None:
    schema = TestClient(app).get("/openapi.json").json()
    seen_with_401: set[tuple[str, str]] = set()

    for route, path in schema["paths"].items():
        for method, operation in path.items():
            errors = {status for status in operation["responses"] if int(status) >= 400}
            assert "422" not in errors
            expected = {"400", "404", "500"}
            if (method, route) in OPERATIONS_WITH_401:
                expected = {"400", "401", "404", "500"}
            assert errors == expected, f"{method.upper()} {route}: {errors}"
            if "401" in errors:
                seen_with_401.add((method, route))
            for status in errors:
                assert operation["responses"][status]["content"]["application/json"]["schema"] == {
                    "type": "object",
                    "properties": {"detail": {"type": "string"}},
                    "required": ["detail"],
                    "additionalProperties": False,
                }
    assert seen_with_401 == OPERATIONS_WITH_401
    component_schemas = schema.get("components", {}).get("schemas", {})
    assert "ErrorDto" not in component_schemas
    assert "AuthTokenPair" not in component_schemas
    assert "ProjectAccessCookieGrant" not in component_schemas
