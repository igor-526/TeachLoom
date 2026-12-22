from sqlalchemy import Column, ForeignKey, Index, SmallInteger, Table
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from utils.basemodel import metadata, timestamp_columns, uuid_pk

# Время — минуты от местной полуночи и ISO-день недели, без дат и UTC. Правила «ровно один участник»,
# день 1..7 и минуты в пределах суток проверяет Entity, без CheckConstraint.
# RESTRICT к ученикам и группам: они только мягко удаляются, физический DELETE не должен стирать план.
calendar_template_events_table = Table(
    "calendar_template_events",
    metadata,
    uuid_pk(),
    Column(
        "week_id",
        PG_UUID(as_uuid=True),
        ForeignKey(
            "calendar_template_weeks.id",
            ondelete="CASCADE",
            name="fk_calendar_template_events_week_id_calendar_template_weeks",
        ),
        nullable=False,
    ),
    Column(
        "student_id",
        PG_UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT", name="fk_calendar_template_events_student_id_students"),
        nullable=True,
    ),
    Column(
        "group_id",
        PG_UUID(as_uuid=True),
        ForeignKey(
            "student_groups.id",
            ondelete="RESTRICT",
            name="fk_calendar_template_events_group_id_student_groups",
        ),
        nullable=True,
    ),
    Column("weekday", SmallInteger, nullable=False),
    Column("start_minute", SmallInteger, nullable=False),
    Column("end_minute", SmallInteger, nullable=False),
    *timestamp_columns(),
)

Index("ix_calendar_template_events_week_id", calendar_template_events_table.c.week_id)
