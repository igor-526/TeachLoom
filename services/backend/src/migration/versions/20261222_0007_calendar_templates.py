"""Add calendar_templates, calendar_template_weeks and calendar_template_events tables.

Schema only. Templates are plan data without history: rows are deleted physically and the database
cascades a template to its weeks and template events. Real calendar_events never reference templates.
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261222_0007"
down_revision = "20261222_0006"
branch_labels = None
depends_on = None


def _timestamp_columns() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    ]


def upgrade() -> None:
    op.create_table(
        "calendar_templates",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        *_timestamp_columns(),
    )
    op.create_index(
        "uq_calendar_templates_lower_name",
        "calendar_templates",
        [sa.text("lower(name)")],
        unique=True,
    )

    op.create_table(
        "calendar_template_weeks",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "template_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey(
                "calendar_templates.id",
                ondelete="CASCADE",
                name="fk_calendar_template_weeks_template_id_calendar_templates",
            ),
            nullable=False,
        ),
        sa.Column("position", sa.Integer(), nullable=False),
        *_timestamp_columns(),
        sa.UniqueConstraint(
            "template_id",
            "position",
            name="uq_calendar_template_weeks_template_id_position",
            deferrable=True,
            initially="IMMEDIATE",
        ),
    )

    op.create_table(
        "calendar_template_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "week_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey(
                "calendar_template_weeks.id",
                ondelete="CASCADE",
                name="fk_calendar_template_events_week_id_calendar_template_weeks",
            ),
            nullable=False,
        ),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("students.id", ondelete="RESTRICT", name="fk_calendar_template_events_student_id_students"),
            nullable=True,
        ),
        sa.Column(
            "group_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey(
                "student_groups.id",
                ondelete="RESTRICT",
                name="fk_calendar_template_events_group_id_student_groups",
            ),
            nullable=True,
        ),
        sa.Column("weekday", sa.SmallInteger(), nullable=False),
        sa.Column("start_minute", sa.SmallInteger(), nullable=False),
        sa.Column("end_minute", sa.SmallInteger(), nullable=False),
        *_timestamp_columns(),
    )
    op.create_index(
        "ix_calendar_template_events_week_id",
        "calendar_template_events",
        ["week_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_calendar_template_events_week_id", table_name="calendar_template_events")
    op.drop_table("calendar_template_events")
    op.drop_table("calendar_template_weeks")
    op.drop_index("uq_calendar_templates_lower_name", table_name="calendar_templates")
    op.drop_table("calendar_templates")
