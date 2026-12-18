from sqlalchemy import Column, DateTime, String, Table

from utils.basemodel import metadata, timestamp_columns, uuid_pk

project_accesses_table = Table(
    "project_accesses",
    metadata,
    uuid_pk(),
    Column("project_name", String(255), nullable=False, index=True),
    Column("name", String(255), nullable=True),
    Column("token", String(128), nullable=False, unique=True, index=True),
    Column("expires_at", DateTime(timezone=True), nullable=True, index=True),
    *timestamp_columns(),
)
