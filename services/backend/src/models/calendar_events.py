from sqlalchemy import Column, DateTime, ForeignKey, Index, String, Table, false
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from utils.basemodel import metadata, soft_delete_columns, timestamp_columns, uuid_pk

# RESTRICT: строки только мягко удаляются, а случайный физический DELETE не должен стирать занятия каскадом.
# Правила «ровно один участник», порядок и длительность проверяет Entity, без CheckConstraint.
calendar_events_table = Table(
    "calendar_events",
    metadata,
    uuid_pk(),
    Column(
        "workspace_id",
        PG_UUID(as_uuid=True),
        ForeignKey(
            "calendar_workspaces.id",
            ondelete="RESTRICT",
            name="fk_calendar_events_workspace_id_calendar_workspaces",
        ),
        nullable=False,
    ),
    Column(
        "student_id",
        PG_UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT", name="fk_calendar_events_student_id_students"),
        nullable=True,
    ),
    Column(
        "group_id",
        PG_UUID(as_uuid=True),
        ForeignKey("student_groups.id", ondelete="RESTRICT", name="fk_calendar_events_group_id_student_groups"),
        nullable=True,
    ),
    Column("starts_at", DateTime(timezone=True), nullable=False),
    Column("ends_at", DateTime(timezone=True), nullable=False),
    Column("status_id", PG_UUID(as_uuid=True), nullable=True),
    Column("comment", String(2047), nullable=True),
    *soft_delete_columns(),
    *timestamp_columns(),
)

# Единственный запрос чтения — занятия воркспейса за интервал; запросов по student_id/group_id нет.
Index(
    "ix_calendar_events_workspace_id_starts_at",
    calendar_events_table.c.workspace_id,
    calendar_events_table.c.starts_at,
    postgresql_where=calendar_events_table.c.is_deleted == false(),
)

Index(
    "ix_calendar_events_status_id",
    calendar_events_table.c.status_id,
    postgresql_where=calendar_events_table.c.status_id.is_not(None),
)
