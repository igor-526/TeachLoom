import os
import socket
from contextlib import ExitStack
from unittest.mock import patch

import pytest


def pytest_configure(config: pytest.Config) -> None:
    isolation = ExitStack()
    config.add_cleanup(isolation.close)
    isolation.enter_context(patch.dict(os.environ, {"SENTRY_ENABLED": "false", "SENTRY_AGENT_HINTS": "0"}, clear=True))
    isolation.enter_context(patch("pydantic_settings.sources.DotEnvSettingsSource._read_env_files", return_value={}))
    isolation.enter_context(
        patch.object(socket.socket, "connect", side_effect=AssertionError("Внешняя сеть запрещена"))
    )
