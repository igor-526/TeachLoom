from datetime import datetime

from pydantic import Field

from .base import Entity, TimeStampMixin


class TeacherEntryTicket(Entity, TimeStampMixin):
    """Доменная сущность одноразового короткоживущего тикета входа преподавателя."""

    ticket_hash: str = Field(default=..., description="SHA-256 хеш одноразового тикета входа в hex-формате")
    project_name: str = Field(default=..., description="Имя каталога проекта для перенаправления после обмена тикета")
    expires_at: datetime = Field(default=..., description="Момент истечения срока действия тикета (UTC)")
    used_at: datetime | None = Field(
        default=None,
        description="Момент погашения тикета (UTC); null до первого использования",
    )
