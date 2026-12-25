from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp_types import ToolAnnotations

from core.exceptions import IntegrationError
from core.schemas.api import WhoamiResponse
from core.services import WhoamiService
from utils.integration_token import current_token


def register_tools(server: MCPServer, service: WhoamiService) -> None:
    @server.tool(
        description="Confirm that the integration token authenticates the teacher of this TeachLoom instance.",
        annotations=ToolAnnotations(read_only_hint=True),
    )
    async def whoami() -> WhoamiResponse:
        token = current_token.get()
        if token is None:
            raise ToolError("Токен интеграции не передан")
        try:
            return await service.whoami(token)
        except IntegrationError as exc:
            raise ToolError(str(exc)) from None
