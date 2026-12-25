import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.sqlalchemy import SqlalchemyIntegration

from settings import settings


def configure_sentry() -> None:
    if not settings.sentry_enabled:
        return

    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        environment=settings.sentry_environment,
        release=settings.sentry_release,
        traces_sample_rate=settings.sentry_traces_sample_rate,
        integrations=[FastApiIntegration(), SqlalchemyIntegration()],
        # Токен может оказаться вложен в объект Request или сериализуемый ответ в локальных переменных.
        data_collection={
            "http_headers": {"request": {"mode": "denylist", "terms": ["x-integration-token"]}},
            "stack_frame_variables": False,
            "http_bodies": [],
        },
    )
