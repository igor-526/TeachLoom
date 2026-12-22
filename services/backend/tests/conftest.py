import os
import socket
from collections.abc import Iterator
from contextlib import ExitStack
from unittest.mock import AsyncMock, Mock, patch

import pytest


def pytest_configure(config: pytest.Config) -> None:
    isolation = ExitStack()
    config.add_cleanup(isolation.close)
    isolation.enter_context(
        patch.dict(os.environ, {"SENTRY_ENABLED": "false", "DEBUG": "false", "SEEDING_ENABLED": "false"}, clear=True)
    )
    isolation.enter_context(patch("pydantic_settings.sources.DotEnvSettingsSource._read_env_files", return_value={}))
    isolation.enter_context(
        patch.object(socket.socket, "connect", side_effect=AssertionError("Внешняя сеть запрещена"))
    )
    isolation.enter_context(patch("sentry_sdk.init", side_effect=AssertionError("Настоящий Sentry запрещён")))
    isolation.enter_context(
        patch("sqlalchemy.ext.asyncio.create_async_engine", return_value=Mock(dispose=AsyncMock()))
    )


@pytest.fixture(autouse=True)
def clear_dependency_overrides() -> Iterator[None]:
    from main import app

    try:
        yield
    finally:
        app.dependency_overrides.clear()
