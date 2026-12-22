from sqlalchemy import Column, ForeignKey, Integer, Table, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from utils.basemodel import metadata, timestamp_columns, uuid_pk

# Диапазон позиций 1..N без пропусков поддерживает сервис недель, без CheckConstraint.
calendar_template_weeks_table = Table(
    "calendar_template_weeks",
    metadata,
    uuid_pk(),
    Column(
        "template_id",
        PG_UUID(as_uuid=True),
        ForeignKey(
            "calendar_templates.id",
            ondelete="CASCADE",
            name="fk_calendar_template_weeks_template_id_calendar_templates",
        ),
        nullable=False,
    ),
    Column("position", Integer, nullable=False),
    *timestamp_columns(),
    # DEFERRABLE INITIALLY IMMEDIATE проверяет уникальность в конце оператора: сдвиг и обмен позиций
    # выполняются одним UPDATE без временных значений.
    UniqueConstraint(
        "template_id",
        "position",
        name="uq_calendar_template_weeks_template_id_position",
        deferrable=True,
        initially="IMMEDIATE",
    ),
)
