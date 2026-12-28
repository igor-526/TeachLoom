import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

import httpx2
from mcp.server.mcpserver import MCPServer
from mcp.server.transport_security import TransportSecuritySettings
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.types import ASGIApp

from api.http import TokenMiddleware
from api.tools import (
    register_calendar_tools,
    register_student_group_tools,
    register_student_tools,
    register_whoami_tool,
)
from depends.services import get_calendar_service, get_student_group_service, get_student_service, get_whoami_service
from settings import Settings
from utils.configure_sentry import configure_sentry


def build_app(settings: Settings, transport: httpx2.AsyncBaseTransport | None = None) -> ASGIApp:
    client = httpx2.AsyncClient(
        base_url=str(settings.backend_url),
        transport=transport if transport is not None else httpx2.AsyncHTTPTransport(retries=0, trust_env=False),
        timeout=httpx2.Timeout(10.0, connect=3.0),
        follow_redirects=False,
        trust_env=False,
    )
    server = MCPServer(name="TeachLoom", instructions="Use whoami to verify access to this TeachLoom instance.")
    register_whoami_tool(server, get_whoami_service(client))
    register_student_tools(server, get_student_service(client))
    register_student_group_tools(server, get_student_group_service(client))
    register_calendar_tools(server, get_calendar_service(client))

    @server.custom_route("/health", methods=["GET"], include_in_schema=False)
    async def health(_request: Request) -> JSONResponse:
        return JSONResponse({"status": "ok"})

    app = server.streamable_http_app(
        stateless_http=True,
        json_response=True,
        transport_security=TransportSecuritySettings(
            allowed_hosts=settings.mcp_allowed_hosts,
            allowed_origins=settings.mcp_allowed_origins,
        ),
    )
    mcp_lifespan = app.router.lifespan_context

    @asynccontextmanager
    async def lifespan(starlette: Starlette) -> AsyncGenerator[None]:
        async with client, mcp_lifespan(starlette):
            yield

    app.router.lifespan_context = lifespan
    return TokenMiddleware(configure_sentry(app, settings))


logging.basicConfig(level=logging.INFO)
app = build_app(Settings())
