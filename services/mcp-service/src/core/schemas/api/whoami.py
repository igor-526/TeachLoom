from typing import Literal

from pydantic import BaseModel, Field


class WhoamiResponse(BaseModel):
    """Роль, подтверждённая backend для текущего токена."""

    role: Literal["teacher"] = Field(default=..., description="Role confirmed by the TeachLoom instance")
