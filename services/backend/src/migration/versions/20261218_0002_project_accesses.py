"""Add project_accesses and teacher_entry_tickets tables."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261218_0002"
down_revision = "20261217_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "project_accesses",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("project_name", sa.String(length=255), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=True),
        sa.Column("token", sa.String(length=128), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_project_accesses_project_name", "project_accesses", ["project_name"], unique=False)
    op.create_index("ix_project_accesses_token", "project_accesses", ["token"], unique=True)
    op.create_index("ix_project_accesses_expires_at", "project_accesses", ["expires_at"], unique=False)

    op.create_table(
        "teacher_entry_tickets",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("ticket_hash", sa.String(length=64), nullable=False),
        sa.Column("project_name", sa.String(length=255), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_teacher_entry_tickets_ticket_hash", "teacher_entry_tickets", ["ticket_hash"], unique=True)
    op.create_index("ix_teacher_entry_tickets_expires_at", "teacher_entry_tickets", ["expires_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_teacher_entry_tickets_expires_at", table_name="teacher_entry_tickets")
    op.drop_index("ix_teacher_entry_tickets_ticket_hash", table_name="teacher_entry_tickets")
    op.drop_table("teacher_entry_tickets")

    op.drop_index("ix_project_accesses_expires_at", table_name="project_accesses")
    op.drop_index("ix_project_accesses_token", table_name="project_accesses")
    op.drop_index("ix_project_accesses_project_name", table_name="project_accesses")
    op.drop_table("project_accesses")
