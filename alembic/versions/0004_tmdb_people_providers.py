"""TMDB fields on movies, people, credits, watch providers

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-01 13:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0004'
down_revision: Union[str, Sequence[str], None] = '0003'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('movies', sa.Column('tmdb_id', sa.Integer(), nullable=True))
    op.add_column('movies', sa.Column('release_date', sa.Date(), nullable=True))
    op.add_column('movies', sa.Column('tmdb_rating', sa.Float(), nullable=True))
    op.add_column('movies', sa.Column('free_stream_url', sa.Text(), nullable=True))
    op.add_column('movies', sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False))
    op.create_unique_constraint('movies_tmdb_id_key', 'movies', ['tmdb_id'])
    op.create_index(op.f('ix_movies_release_date'), 'movies', ['release_date'], unique=False)

    op.create_table('people',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('tmdb_id', sa.Integer(), nullable=True),
        sa.Column('name', sa.String(length=200), nullable=False),
        sa.Column('profile_url', sa.Text(), nullable=True),
        sa.Column('known_for', sa.String(length=50), server_default='', nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('tmdb_id'),
    )
    op.create_table('credits',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('movie_id', sa.Integer(), nullable=False),
        sa.Column('person_id', sa.Integer(), nullable=False),
        sa.Column('role', sa.String(length=20), nullable=False),
        sa.Column('character', sa.String(length=200), server_default='', nullable=False),
        sa.Column('position', sa.Integer(), server_default='0', nullable=False),
        sa.CheckConstraint("role IN ('actor', 'director')", name='ck_credits_role'),
        sa.ForeignKeyConstraint(['movie_id'], ['movies.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['person_id'], ['people.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('movie_id', 'person_id', 'role', name='uq_credits_movie_person_role'),
    )
    op.create_index(op.f('ix_credits_movie_id'), 'credits', ['movie_id'], unique=False)
    op.create_index(op.f('ix_credits_person_id'), 'credits', ['person_id'], unique=False)
    op.create_table('watch_providers',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('movie_id', sa.Integer(), nullable=False),
        sa.Column('region', sa.String(length=2), nullable=False),
        sa.Column('provider_name', sa.String(length=100), nullable=False),
        sa.Column('kind', sa.String(length=10), nullable=False),
        sa.Column('logo_url', sa.Text(), nullable=True),
        sa.Column('link', sa.Text(), nullable=True),
        sa.CheckConstraint("kind IN ('flatrate', 'free', 'ads', 'rent', 'buy')", name='ck_watch_providers_kind'),
        sa.ForeignKeyConstraint(['movie_id'], ['movies.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('movie_id', 'region', 'provider_name', 'kind', name='uq_watch_providers'),
    )
    op.create_index(op.f('ix_watch_providers_movie_id'), 'watch_providers', ['movie_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_watch_providers_movie_id'), table_name='watch_providers')
    op.drop_table('watch_providers')
    op.drop_index(op.f('ix_credits_person_id'), table_name='credits')
    op.drop_index(op.f('ix_credits_movie_id'), table_name='credits')
    op.drop_table('credits')
    op.drop_table('people')
    op.drop_index(op.f('ix_movies_release_date'), table_name='movies')
    op.drop_constraint('movies_tmdb_id_key', 'movies', type_='unique')
    op.drop_column('movies', 'created_at')
    op.drop_column('movies', 'free_stream_url')
    op.drop_column('movies', 'tmdb_rating')
    op.drop_column('movies', 'release_date')
    op.drop_column('movies', 'tmdb_id')
