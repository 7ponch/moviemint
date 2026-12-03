"""preferences backdrops playlist colour

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-01 22:19:03.223237

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '0009'
down_revision: Union[str, Sequence[str], None] = '0008'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('movies', sa.Column('backdrop_url', sa.Text(), nullable=True))
    op.add_column('playlists', sa.Column('color', sa.String(length=12), server_default='periwinkle', nullable=False))
    op.add_column('series', sa.Column('backdrop_url', sa.Text(), nullable=True))
    op.add_column('users', sa.Column('preferences', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False))


def downgrade() -> None:
    op.drop_column('users', 'preferences')
    op.drop_column('series', 'backdrop_url')
    op.drop_column('playlists', 'color')
    op.drop_column('movies', 'backdrop_url')
