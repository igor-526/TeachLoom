"""Add students, student_groups and student_group_members tables."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261221_0005"
down_revision = "20261221_0004"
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
        "students",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("last_name", sa.String(length=100), nullable=False),
        sa.Column("first_name", sa.String(length=100), nullable=False),
        sa.Column("middle_name", sa.String(length=100), server_default=sa.text("''"), nullable=False),
        sa.Column("comment", sa.String(length=1000), server_default=sa.text("''"), nullable=False),
        *_service_columns(),
    )

    op.create_table(
        "student_groups",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("comment", sa.String(length=1000), server_default=sa.text("''"), nullable=False),
        *_service_columns(),
    )
    op.create_index(
        "uq_student_groups_lower_name",
        "student_groups",
        [sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("is_deleted = false"),
    )

    op.create_table(
        "student_group_members",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("students.id", ondelete="RESTRICT", name="fk_student_group_members_student_id_students"),
            nullable=False,
        ),
        sa.Column(
            "group_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey(
                "student_groups.id",
                ondelete="RESTRICT",
                name="fk_student_group_members_group_id_student_groups",
            ),
            nullable=False,
        ),
        *_service_columns(),
    )
    op.create_index(
        "ix_student_group_members_student_id",
        "student_group_members",
        ["student_id"],
        unique=False,
    )
    op.create_index(
        "uq_student_group_members_group_id_student_id",
        "student_group_members",
        ["group_id", "student_id"],
        unique=True,
        postgresql_where=sa.text("is_deleted = false"),
    )


def downgrade() -> None:
    op.drop_index("uq_student_group_members_group_id_student_id", table_name="student_group_members")
    op.drop_index("ix_student_group_members_student_id", table_name="student_group_members")
    op.drop_table("student_group_members")

    op.drop_index("uq_student_groups_lower_name", table_name="student_groups")
    op.drop_table("student_groups")

    op.drop_table("students")
