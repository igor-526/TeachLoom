from typing import Literal
from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class CalendarTemplateWeekCard(BaseSchema):
    """Карточка недели цикла шаблона."""

    id: UUID = Field(default=..., description="Идентификатор недели шаблона")
    template_id: UUID = Field(default=..., description="Идентификатор шаблона недели")
    position: int = Field(default=..., description="Номер недели в цикле от 1 до числа недель шаблона, без пропусков")


class CalendarTemplateWeekSwapRequest(BaseSchema):
    """Запрос на обмен позиций двух недель одного шаблона вместе с их занятиями."""

    other_week_id: UUID = Field(default=..., description="Идентификатор другой недели того же шаблона")


class CalendarTemplateWeekStatusResponse(BaseSchema):
    """Ответ об успешной очистке, обмене или удалении недели; новый порядок клиент перечитывает."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешного действия с неделей")
