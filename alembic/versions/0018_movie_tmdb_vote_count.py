"""movies: TMDB vote count, so world-famous films are never marked as hidden gems

Revision ID: 0018
Revises: 0017
Create Date: 2026-12-07 20:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0018'
down_revision: Union[str, Sequence[str], None] = '0017'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('movies', sa.Column('tmdb_vote_count', sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column('movies', 'tmdb_vote_count')
