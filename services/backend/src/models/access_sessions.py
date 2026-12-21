from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, String, Table, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from utils.basemodel import metadata, uuid_pk

# Без timestamp_columns(): started_at/last_seen_at — доменные времена, updated_at дублировал бы last_seen_at.
access_sessions_table = Table(
    "access_sessions",
    metadata,
    uuid_pk(),
    # RESTRICT: ссылки с историей посещений не удаляются, отзыв только выставляет expires_at.
    Column(
        "project_access_id",
        PG_UUID(as_uuid=True),
        ForeignKey("project_accesses.id", ondelete="RESTRICT"),
        nullable=False,
    ),
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("last_seen_at", DateTime(timezone=True), nullable=False),
    Column("first_ip", String(45), nullable=True),
    Column("last_ip", String(45), nullable=True),
    Column("user_agent", String(512), nullable=True),
    Column("ping_count", Integer(), nullable=False, server_default=text("1")),
    Index("ix_access_sessions_project_access_id_last_seen_at", "project_access_id", "last_seen_at"),
)
