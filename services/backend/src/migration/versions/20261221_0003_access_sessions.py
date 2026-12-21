"""Add access_sessions table."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261221_0003"
down_revision = "20261218_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "access_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "project_access_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("project_accesses.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("first_ip", sa.String(length=45), nullable=True),
        sa.Column("last_ip", sa.String(length=45), nullable=True),
        sa.Column("user_agent", sa.String(length=512), nullable=True),
        sa.Column("ping_count", sa.Integer(), server_default=sa.text("1"), nullable=False),
    )
    op.create_index(
        "ix_access_sessions_project_access_id_last_seen_at",
        "access_sessions",
        ["project_access_id", "last_seen_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_access_sessions_project_access_id_last_seen_at", table_name="access_sessions")
    op.drop_table("access_sessions")
