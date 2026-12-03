"""dubbing studios and movie dubs

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-01 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0007'
down_revision: Union[str, Sequence[str], None] = '0006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('dubbing_studios',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('url', sa.Text(), nullable=True),
        sa.Column('description', sa.String(length=1000), server_default='', nullable=False),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['created_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('uq_dubbing_studios_name_lower', 'dubbing_studios', [sa.text('lower(name)')], unique=True)
    op.create_table('movie_dubs',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('movie_id', sa.Integer(), nullable=False),
        sa.Column('studio_id', sa.Integer(), nullable=False),
        sa.Column('language', sa.String(length=10), nullable=False),
        sa.Column('watch_url', sa.Text(), nullable=True),
        sa.Column('added_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['added_by'], ['users.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['movie_id'], ['movies.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['studio_id'], ['dubbing_studios.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('movie_id', 'studio_id', 'language', name='uq_movie_dubs'),
    )
    op.create_index(op.f('ix_movie_dubs_movie_id'), 'movie_dubs', ['movie_id'], unique=False)
    op.create_index(op.f('ix_movie_dubs_studio_id'), 'movie_dubs', ['studio_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_movie_dubs_studio_id'), table_name='movie_dubs')
    op.drop_index(op.f('ix_movie_dubs_movie_id'), table_name='movie_dubs')
    op.drop_table('movie_dubs')
    op.drop_index('uq_dubbing_studios_name_lower', table_name='dubbing_studios')
    op.drop_table('dubbing_studios')
