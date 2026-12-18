from sqlalchemy import Column, DateTime, String, Table

from utils.basemodel import metadata, timestamp_columns, uuid_pk

teacher_entry_tickets_table = Table(
    "teacher_entry_tickets",
    metadata,
    uuid_pk(),
    Column("ticket_hash", String(64), nullable=False, unique=True, index=True),
    Column("project_name", String(255), nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False, index=True),
    Column("used_at", DateTime(timezone=True), nullable=True),
    *timestamp_columns(),
)
