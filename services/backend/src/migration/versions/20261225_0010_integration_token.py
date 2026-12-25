"""Единственный токен интеграции преподавателя."""

import sqlalchemy as sa
from alembic import op

revision = "20261225_0010"
down_revision = "20261225_0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "integration_tokens",
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("uq_integration_tokens_singleton", "integration_tokens", [sa.text("(1)")], unique=True)


def downgrade() -> None:
    op.drop_table("integration_tokens")
