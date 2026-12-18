from pydantic import Field

from core.schemas.baseschema import BaseSchema


class AuthTokenPair(BaseSchema):
    """Внутренняя пара JWT-токенов доступа и обновления для записи в cookie."""

    access_token: str = Field(default=..., description="JWT-токен доступа преподавателя для защищённых запросов")
    refresh_token: str = Field(default=..., description="JWT-токен обновления для перевыпуска пары токенов")
