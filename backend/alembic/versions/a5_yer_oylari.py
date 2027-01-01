"""Gizemli yerler için oy tablosu

Revision ID: a5
Revises: a4
Create Date: 2027-01-01

"""
from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "a5"
down_revision: Union[str, None] = "a4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "place_votes",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("place_id", sa.String(120), nullable=False),
        sa.Column(
            "user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("vote", sa.String(16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()")),
        sa.UniqueConstraint("place_id", "user_id", name="uq_place_votes_place_user"),
    )
    op.create_index("ix_place_votes_user_id", "place_votes", ["user_id"])


def downgrade() -> None:
    op.drop_table("place_votes")
