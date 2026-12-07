"""taste_profiles: cached AI film-taste portrait, optional quiz answers and daily AI usage

Revision ID: 0016
Revises: 0015
Create Date: 2026-12-07 12:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = '0016'
down_revision: Union[str, Sequence[str], None] = '0015'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'taste_profiles',
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('portrait', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('quiz', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False),
        sa.Column('signals_seen', sa.Integer(), server_default='0', nullable=False),
        sa.Column('usage', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False),
        sa.Column('refreshed_at', sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_table('taste_profiles')
