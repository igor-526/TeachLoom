"""Add folders and project_placements tables."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261221_0004"
down_revision = "20261221_0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "folders",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "parent_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("folders.id", ondelete="RESTRICT", name="fk_folders_parent_id_folders"),
            nullable=True,
        ),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("description", sa.String(length=500), server_default=sa.text("''"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_folders_parent_id", "folders", ["parent_id"], unique=False)
    op.create_index(
        "uq_folders_parent_id_lower_name",
        "folders",
        ["parent_id", sa.text("lower(name)")],
        unique=True,
        postgresql_nulls_not_distinct=True,
    )

    op.create_table(
        "project_placements",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("project_name", sa.String(length=255), nullable=False),
        sa.Column(
            "folder_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("folders.id", ondelete="RESTRICT", name="fk_project_placements_folder_id_folders"),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("project_name", "folder_id", name="uq_project_placements_project_name_folder_id"),
    )
    op.create_index("ix_project_placements_folder_id", "project_placements", ["folder_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_project_placements_folder_id", table_name="project_placements")
    op.drop_table("project_placements")

    op.drop_index("uq_folders_parent_id_lower_name", table_name="folders")
    op.drop_index("ix_folders_parent_id", table_name="folders")
    op.drop_table("folders")
