"""Add calendar_workspaces and calendar_events tables.

Schema only: the main workspace row is created by application seeding at backend startup,
so migrations must run before the backend starts.
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261222_0006"
down_revision = "20261221_0005"
branch_labels = None
depends_on = None


def _service_columns() -> list[sa.Column]:
    return [
        sa.Column("is_deleted", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    ]


def upgrade() -> None:
    op.create_table(
        "calendar_workspaces",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        *_service_columns(),
    )
    op.create_index(
        "uq_calendar_workspaces_lower_name",
        "calendar_workspaces",
        [sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("is_deleted = false"),
    )

    op.create_table(
        "calendar_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "workspace_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey(
                "calendar_workspaces.id",
                ondelete="RESTRICT",
                name="fk_calendar_events_workspace_id_calendar_workspaces",
            ),
            nullable=False,
        ),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("students.id", ondelete="RESTRICT", name="fk_calendar_events_student_id_students"),
            nullable=True,
        ),
        sa.Column(
            "group_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("student_groups.id", ondelete="RESTRICT", name="fk_calendar_events_group_id_student_groups"),
            nullable=True,
        ),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        *_service_columns(),
    )
    op.create_index(
        "ix_calendar_events_workspace_id_starts_at",
        "calendar_events",
        ["workspace_id", "starts_at"],
        unique=False,
        postgresql_where=sa.text("is_deleted = false"),
    )


def downgrade() -> None:
    op.drop_index("ix_calendar_events_workspace_id_starts_at", table_name="calendar_events")
    op.drop_table("calendar_events")

    op.drop_index("uq_calendar_workspaces_lower_name", table_name="calendar_workspaces")
    op.drop_table("calendar_workspaces")
