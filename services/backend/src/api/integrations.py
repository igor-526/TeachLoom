from fastapi import APIRouter, Depends, Response

from api.responses import NO_STORE_HEADER, UNAUTHORIZED_RESPONSE
from core.schemas.api import IntegrationMeResponse
from depends.auth import require_integration_access

router = APIRouter(
    prefix="/api/integrations",
    tags=["Integrations"],
    dependencies=[Depends(require_integration_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("/me")
async def get_integration_me(response: Response) -> IntegrationMeResponse:
    response.headers["Cache-Control"] = NO_STORE_HEADER
    return IntegrationMeResponse()
