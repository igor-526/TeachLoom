from typing import Any, cast

import sentry_sdk
from sentry_sdk.integrations.asgi import SentryAsgiMiddleware
from starlette.types import ASGIApp

from settings import Settings
from utils.integration_token import SECRET_HEADERS, redact


def _scrub(value: Any) -> Any:
    if isinstance(value, str):
        return redact(value)
    if isinstance(value, dict):
        return {redact(key): _scrub(item) for key, item in value.items() if key.lower() not in SECRET_HEADERS}
    if isinstance(value, (list, tuple)):
        return [_scrub(item) for item in value]
    return value


def _scrub_event(event: Any, _hint: Any) -> Any:
    return _scrub(event)


def configure_sentry(app: ASGIApp, settings: Settings) -> ASGIApp:
    if not settings.sentry_enabled:
        return app
    dsn = settings.sentry_dsn.get_secret_value()
    if not dsn:
        raise ValueError("При включённом Sentry требуется SENTRY_DSN")
    sentry_sdk.init(
        dsn=dsn,
        environment=settings.sentry_environment,
        release=settings.sentry_release,
        traces_sample_rate=settings.sentry_traces_sample_rate,
        # Принимаем только обработанный ASGI scope, включая события транзакций.
        default_integrations=False,
        auto_enabling_integrations=False,
        data_collection={
            "stack_frame_variables": False,
            "http_headers": {"request": {"mode": "off"}},
            "http_bodies": [],
            "cookies": {"mode": "off"},
            "url_query_params": {"mode": "off"},
        },
        before_send=_scrub_event,
        before_send_span=_scrub_event,
    )
    return cast(ASGIApp, SentryAsgiMiddleware(app, asgi_version=3))
