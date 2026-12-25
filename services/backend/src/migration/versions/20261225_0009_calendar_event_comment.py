"""Необязательный комментарий к занятию расписания."""

import sqlalchemy as sa
from alembic import op

revision = "20261225_0009"
down_revision = "20261222_0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("calendar_events", sa.Column("comment", sa.String(2047), nullable=True))


def downgrade() -> None:
    op.drop_column("calendar_events", "comment")
