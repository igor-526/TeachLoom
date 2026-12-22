"""Пользовательские настройки и необязательный статус занятия расписания."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261222_0008"
down_revision = "20261222_0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "user_settings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("key", sa.String(128), nullable=False, unique=True),
        sa.Column("name", sa.String(255), nullable=True),
        sa.Column("value", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column("calendar_events", sa.Column("status_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_index(
        "ix_calendar_events_status_id",
        "calendar_events",
        ["status_id"],
        postgresql_where=sa.text("status_id IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("ix_calendar_events_status_id", table_name="calendar_events")
    op.drop_column("calendar_events", "status_id")
    op.drop_table("user_settings")
