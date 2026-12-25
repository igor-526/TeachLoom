from sqlalchemy import Column, DateTime, Index, String, Table, text

from utils.basemodel import metadata

integration_tokens_table = Table(
    "integration_tokens",
    metadata,
    Column("token_hash", String(64), nullable=False),
    Column("issued_at", DateTime(timezone=True), nullable=False),
    # Все строки конфликтуют по одному ключу, поэтому отдельный идентификатор не нужен.
    Index("uq_integration_tokens_singleton", text("(1)"), unique=True),
)
