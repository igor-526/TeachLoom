from sqlalchemy import Column, String, Table
from sqlalchemy.dialects.postgresql import JSONB

from utils.basemodel import metadata, timestamp_columns, uuid_pk

user_settings_table = Table(
    "user_settings",
    metadata,
    uuid_pk(),
    Column("key", String(128), nullable=False, unique=True),
    Column("name", String(255), nullable=True),
    Column("value", JSONB(), nullable=False),
    *timestamp_columns(),
)
